//! Livery Ledger: the public record behind the gate.
//!
//! Sellers anchor Merkle roots of their receipts and file incidents against agents.
//! Only the account that holds an agent's CIS-8004 token can resolve its incidents.
//! `proveImpersonation` needs no trust in the reporter: the contract checks the offence itself.
#![no_std]
use concordium_std::*;

mod proof;
use proof::{check_impersonation, ImpersonationParams};

type Hash = [u8; 32];

/// Highest incident severity. 1 is minor, 3 is serious.
const MAX_SEVERITY: u8 = 3;

#[derive(Serialize, SchemaType, Clone, Copy, PartialEq, Eq, Debug)]
pub enum Action {
    Dismissed,
    Paused,
    Revoked,
    Remediated,
}

#[derive(Serialize, SchemaType, Clone, PartialEq, Eq, Debug)]
pub struct Anchor {
    pub root: Hash,
    pub count: u32,
    pub sender: AccountAddress,
    pub at: Timestamp,
}

#[derive(Serialize, SchemaType, Clone, PartialEq, Eq, Debug)]
pub struct Incident {
    /// CIS-8004 token id of the agent.
    pub agent: u64,
    pub evidence_hash: Hash,
    pub severity: u8,
    pub reporter: AccountAddress,
    pub filed_at: Timestamp,
    pub resolution: Option<Action>,
    /// Set when the contract proved the offence: the account whose key signed it.
    pub offender: Option<AccountAddress>,
}

#[derive(Serial, DeserialWithState)]
#[concordium(state_parameter = "S")]
struct State<S = StateApi> {
    /// The CIS-8004 agent registry that says who owns an agent.
    registry: ContractAddress,
    /// The CIS-8 key registry that says which account answers for a key.
    keys: ContractAddress,
    anchors: StateMap<u64, Anchor, S>,
    anchor_count: u64,
    incidents: StateMap<u64, Incident, S>,
    incident_count: u64,
    /// Signatures already used as proof.
    proven: StateSet<[u8; 32], S>,
}

#[derive(Serialize, SchemaType)]
pub struct InitParams {
    pub registry: ContractAddress,
    pub keys: ContractAddress,
}

#[derive(Serialize, SchemaType)]
pub enum Event {
    RootAnchored {
        id: u64,
        root: Hash,
        count: u32,
        sender: AccountAddress,
    },
    IncidentFiled {
        id: u64,
        agent: u64,
        evidence_hash: Hash,
        severity: u8,
        reporter: AccountAddress,
    },
    IncidentResolved {
        id: u64,
        agent: u64,
        action: Action,
        owner: AccountAddress,
    },
    ImpersonationProven {
        id: u64,
        agent: u64,
        offender: AccountAddress,
        evidence_hash: Hash,
        reporter: AccountAddress,
    },
}

#[derive(Serialize, SchemaType, Reject, PartialEq, Eq, Debug)]
pub enum Error {
    #[from(ParseError)]
    ParseParams,
    #[from(LogError)]
    Log,
    /// Only accounts may call this, not contracts.
    AccountsOnly,
    EmptyBatch,
    BadSeverity,
    UnknownIncident,
    AlreadyResolved,
    /// The caller does not hold the agent's registry token.
    NotAgentOwner,
    /// The registry could not answer the ownership query.
    Registry,
    /// The signed message is not a Livery handshake claiming this agent's badge.
    NotThisBadge,
    /// The signed message is too old or dated too far ahead.
    OutOfTime,
    UnsupportedKey,
    BadSignature,
    /// The signing key answers to no active account.
    KeyNotBound,
    /// The signer is entitled to the badge, so this proves nothing.
    NotImpersonation,
    AlreadyProven,
}

#[derive(Serialize, SchemaType)]
pub struct AnchorParams {
    pub root: Hash,
    pub count: u32,
}

#[derive(Serialize, SchemaType)]
pub struct IncidentParams {
    pub agent: u64,
    pub evidence_hash: Hash,
    pub severity: u8,
}

#[derive(Serialize, SchemaType)]
pub struct ResolveParams {
    pub id: u64,
    pub action: Action,
}

/// One CIS-2 `balanceOf` query. CIS-8004 token ids are eight bytes, prefixed by their length.
#[derive(Serialize)]
struct BalanceQuery {
    id_length: u8,
    token_id: u64,
    address: Address,
}

#[derive(Serialize)]
struct BalanceQueries(#[concordium(size_length = 2)] Vec<BalanceQuery>);

/// An agent token is held or not, so each amount is a single byte.
#[derive(Serialize)]
struct Balances(#[concordium(size_length = 2)] Vec<u8>);

fn account_sender(ctx: &ReceiveContext) -> Result<AccountAddress, Error> {
    match ctx.sender() {
        Address::Account(account) => Ok(account),
        Address::Contract(_) => Err(Error::AccountsOnly),
    }
}

#[init(contract = "livery_ledger", parameter = "InitParams")]
fn init(ctx: &InitContext, state_builder: &mut StateBuilder) -> InitResult<State> {
    let params: InitParams = ctx.parameter_cursor().get()?;
    Ok(State {
        registry: params.registry,
        keys: params.keys,
        proven: state_builder.new_set(),
        anchors: state_builder.new_map(),
        anchor_count: 0,
        incidents: state_builder.new_map(),
        incident_count: 0,
    })
}

#[receive(
    contract = "livery_ledger",
    name = "anchorRoot",
    parameter = "AnchorParams",
    error = "Error",
    mutable,
    enable_logger
)]
fn anchor_root(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<(), Error> {
    let params: AnchorParams = ctx.parameter_cursor().get()?;
    let sender = account_sender(ctx)?;
    ensure!(params.count > 0, Error::EmptyBatch);
    let state = host.state_mut();
    let id = state.anchor_count;
    state.anchor_count += 1;
    let _ = state.anchors.insert(
        id,
        Anchor {
            root: params.root,
            count: params.count,
            sender,
            at: ctx.metadata().slot_time(),
        },
    );
    logger.log(&Event::RootAnchored {
        id,
        root: params.root,
        count: params.count,
        sender,
    })?;
    Ok(())
}

#[receive(
    contract = "livery_ledger",
    name = "fileIncident",
    parameter = "IncidentParams",
    error = "Error",
    mutable,
    enable_logger
)]
fn file_incident(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<(), Error> {
    let params: IncidentParams = ctx.parameter_cursor().get()?;
    let reporter = account_sender(ctx)?;
    ensure!(
        (1..=MAX_SEVERITY).contains(&params.severity),
        Error::BadSeverity
    );
    let state = host.state_mut();
    let id = state.incident_count;
    state.incident_count += 1;
    let _ = state.incidents.insert(
        id,
        Incident {
            agent: params.agent,
            evidence_hash: params.evidence_hash,
            severity: params.severity,
            reporter,
            filed_at: ctx.metadata().slot_time(),
            resolution: None,
            offender: None,
        },
    );
    logger.log(&Event::IncidentFiled {
        id,
        agent: params.agent,
        evidence_hash: params.evidence_hash,
        severity: params.severity,
        reporter,
    })?;
    Ok(())
}

/// Anyone holding a handshake in which a key claimed a badge it does not back can put it on record.
#[receive(
    contract = "livery_ledger",
    name = "proveImpersonation",
    parameter = "ImpersonationParams",
    error = "Error",
    mutable,
    enable_logger,
    crypto_primitives
)]
fn prove_impersonation(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
    crypto: &impl HasCryptoPrimitives,
) -> Result<(), Error> {
    let params: ImpersonationParams = ctx.parameter_cursor().get()?;
    let reporter = account_sender(ctx)?;
    let proven = check_impersonation(host, crypto, &params, ctx.metadata().slot_time())?;
    let state = host.state_mut();
    ensure!(state.proven.insert(proven.signature_id), Error::AlreadyProven);
    let id = state.incident_count;
    state.incident_count += 1;
    let _ = state.incidents.insert(
        id,
        Incident {
            agent: params.agent,
            evidence_hash: proven.evidence_hash,
            severity: MAX_SEVERITY,
            reporter,
            filed_at: ctx.metadata().slot_time(),
            resolution: None,
            offender: Some(proven.offender),
        },
    );
    logger.log(&Event::ImpersonationProven {
        id,
        agent: params.agent,
        offender: proven.offender,
        evidence_hash: proven.evidence_hash,
        reporter,
    })?;
    Ok(())
}

#[receive(
    contract = "livery_ledger",
    name = "resolveIncident",
    parameter = "ResolveParams",
    error = "Error",
    mutable,
    enable_logger
)]
fn resolve_incident(
    ctx: &ReceiveContext,
    host: &mut Host<State>,
    logger: &mut Logger,
) -> Result<(), Error> {
    let params: ResolveParams = ctx.parameter_cursor().get()?;
    let owner = account_sender(ctx)?;
    let incident = host
        .state()
        .incidents
        .get(&params.id)
        .map(|i| i.clone())
        .ok_or(Error::UnknownIncident)?;
    ensure!(incident.resolution.is_none(), Error::AlreadyResolved);
    ensure!(
        holds_agent(host, incident.agent, owner)?,
        Error::NotAgentOwner
    );
    let agent = incident.agent;
    let _ = host.state_mut().incidents.insert(
        params.id,
        Incident {
            resolution: Some(params.action),
            ..incident
        },
    );
    logger.log(&Event::IncidentResolved {
        id: params.id,
        agent,
        action: params.action,
        owner,
    })?;
    Ok(())
}

fn holds_agent(host: &Host<State>, agent: u64, account: AccountAddress) -> Result<bool, Error> {
    let queries = BalanceQueries(vec![BalanceQuery {
        id_length: 8,
        token_id: agent,
        address: Address::Account(account),
    }]);
    let response = host
        .invoke_contract_read_only(
            &host.state().registry,
            &queries,
            EntrypointName::new_unchecked("balanceOf"),
            Amount::zero(),
        )
        .map_err(|_| Error::Registry)?;
    let balances: Balances = response
        .ok_or(Error::Registry)?
        .get()
        .map_err(|_| Error::Registry)?;
    Ok(balances.0 == [1])
}

#[receive(
    contract = "livery_ledger",
    name = "getAnchor",
    parameter = "u64",
    return_value = "Option<Anchor>",
    error = "Error"
)]
fn get_anchor(ctx: &ReceiveContext, host: &Host<State>) -> Result<Option<Anchor>, Error> {
    let id: u64 = ctx.parameter_cursor().get()?;
    Ok(host.state().anchors.get(&id).map(|a| a.clone()))
}

#[receive(
    contract = "livery_ledger",
    name = "getIncident",
    parameter = "u64",
    return_value = "Option<Incident>",
    error = "Error"
)]
fn get_incident(ctx: &ReceiveContext, host: &Host<State>) -> Result<Option<Incident>, Error> {
    let id: u64 = ctx.parameter_cursor().get()?;
    Ok(host.state().incidents.get(&id).map(|i| i.clone()))
}

#[derive(Serialize, SchemaType)]
pub struct Counts {
    pub anchors: u64,
    pub incidents: u64,
}

#[receive(
    contract = "livery_ledger",
    name = "counts",
    return_value = "Counts",
    error = "Error"
)]
fn counts(_ctx: &ReceiveContext, host: &Host<State>) -> Result<Counts, Error> {
    Ok(Counts {
        anchors: host.state().anchor_count,
        incidents: host.state().incident_count,
    })
}
