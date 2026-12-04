//! Livery Ledger: the public record behind the gate.
//!
//! Sellers anchor Merkle roots of their receipts and file incidents against agents.
//! Only the account that holds an agent's CIS-8004 token can resolve its incidents.
use concordium_std::*;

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
}

#[derive(Serial, DeserialWithState)]
#[concordium(state_parameter = "S")]
struct State<S = StateApi> {
    /// The CIS-8004 agent registry that says who owns an agent.
    registry: ContractAddress,
    anchors: StateMap<u64, Anchor, S>,
    anchor_count: u64,
    incidents: StateMap<u64, Incident, S>,
    incident_count: u64,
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

#[init(contract = "livery_ledger", parameter = "ContractAddress")]
fn init(ctx: &InitContext, state_builder: &mut StateBuilder) -> InitResult<State> {
    Ok(State {
        registry: ctx.parameter_cursor().get()?,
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
        .map_err(|_: CallContractError<()>| Error::Registry)?;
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
