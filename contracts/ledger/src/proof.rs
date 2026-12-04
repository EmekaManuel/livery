//! Deciding on chain whether a signed handshake was an impersonation.
use crate::{Error, State};
use concordium_std::*;

/// What a buyer signs: `livery-handshake/v2|badge|nonce|audience|method|path|expiry`.
const PREFIX: &str = "livery-handshake/v2|";
/// How far from the chain's clock the signed expiry may be, either way.
const WINDOW_MS: u64 = 10 * 60 * 1000;
const ACTIVE: u8 = 0;

/// A CIS-8 external key id.
#[derive(Serialize, SchemaType, Clone, PartialEq, Eq, Debug)]
pub struct ExternalKey {
    pub namespace: String,
    pub key_type: String,
    pub public_key: Vec<u8>,
}

#[derive(Serialize, SchemaType)]
pub struct ImpersonationParams {
    /// CIS-8004 token id of the agent whose badge was claimed.
    pub agent: u64,
    /// The key that signed.
    pub key: ExternalKey,
    #[concordium(size_length = 2)]
    pub message: Vec<u8>,
    pub signature: [u8; 64],
}

/// A CIS-8 registration, in the order the standard serializes it.
#[derive(Serialize)]
struct Registration {
    owner: AccountAddress,
    key: ExternalKey,
    proof_scheme: String,
    metadata: Vec<(String, String)>,
    status: u8,
    last_updated: u64,
}

/// The start of a CIS-8004 agent record. What follows is not needed here and is left unread.
#[derive(Serialize)]
struct AgentHead {
    token_id_length: u8,
    token_id: u64,
    owner: AccountAddress,
    agent_uri: Option<String>,
    metadata_hash: Option<[u8; 32]>,
    external_reference: Option<ExternalReference>,
}

#[derive(Serialize)]
struct ExternalReference {
    contract: ContractAddress,
    kind: u8,
    key: ExternalKey,
}

#[derive(Serialize)]
struct TokenId {
    length: u8,
    id: u64,
}

pub struct Proven {
    pub offender: AccountAddress,
    pub evidence_hash: [u8; 32],
    pub signature_id: [u8; 32],
}

pub(crate) fn check_impersonation(
    host: &Host<State>,
    crypto: &impl HasCryptoPrimitives,
    params: &ImpersonationParams,
    now: Timestamp,
) -> Result<Proven, Error> {
    let registry = host.state().registry;
    let message = core::str::from_utf8(&params.message).map_err(|_| Error::NotThisBadge)?;
    let rest = message.strip_prefix(PREFIX).ok_or(Error::NotThisBadge)?;
    let badge = rest.split('|').next().ok_or(Error::NotThisBadge)?;
    ensure!(
        badge.as_bytes() == badge_of(crypto, registry, params.agent).as_slice(),
        Error::NotThisBadge
    );

    let expiry: u64 = rest
        .rsplit('|')
        .next()
        .and_then(|e| e.parse().ok())
        .ok_or(Error::NotThisBadge)?;
    let expiry_ms = expiry.checked_mul(1000).ok_or(Error::OutOfTime)?;
    ensure!(
        expiry_ms.abs_diff(now.timestamp_millis()) <= WINDOW_MS,
        Error::OutOfTime
    );

    ensure!(params.key.key_type == "ed25519", Error::UnsupportedKey);
    let public_key: [u8; 32] = params
        .key
        .public_key
        .as_slice()
        .try_into()
        .map_err(|_| Error::UnsupportedKey)?;
    ensure!(
        crypto.verify_ed25519_signature(
            PublicKeyEd25519(public_key),
            SignatureEd25519(params.signature),
            &params.message,
        ),
        Error::BadSignature
    );

    let keys = host.state().keys;
    let binding: Option<Registration> = query(host, &keys, "ownerOfKey", &params.key)?;
    let binding = binding.ok_or(Error::KeyNotBound)?;
    ensure!(binding.status == ACTIVE, Error::KeyNotBound);

    let token = TokenId {
        length: 8,
        id: params.agent,
    };
    let agent: Option<AgentHead> = query(host, &registry, "agentOf", &token)?;
    // A revoked agent has no key on record, so nothing can be proven about it.
    let agent = agent.ok_or(Error::NotImpersonation)?;
    let reference = agent.external_reference.ok_or(Error::NotImpersonation)?;
    ensure!(
        binding.owner != agent.owner && reference.key.public_key != params.key.public_key,
        Error::NotImpersonation
    );

    let evidence_hash = crypto.hash_sha2_256(&params.message).0;
    let mut identity = evidence_hash.to_vec();
    identity.extend_from_slice(&public_key);
    Ok(Proven {
        offender: binding.owner,
        evidence_hash,
        signature_id: crypto.hash_sha2_256(&identity).0,
    })
}

fn query<P: Serial, R: Deserial>(
    host: &Host<State>,
    contract: &ContractAddress,
    entrypoint: &str,
    parameter: &P,
) -> Result<R, Error> {
    host.invoke_contract_read_only(
        contract,
        parameter,
        EntrypointName::new_unchecked(entrypoint),
        Amount::zero(),
    )
    .map_err(|_| Error::Registry)?
    .ok_or(Error::Registry)?
    .get()
    .map_err(|_| Error::Registry)
}

/// The badge string: Base58Check of the CIS-2 token address (version 2, LEB128 contract
/// index and subindex, then the eight token id bytes).
fn badge_of(crypto: &impl HasCryptoPrimitives, registry: ContractAddress, token: u64) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(32);
    bytes.push(2);
    push_leb128(&mut bytes, registry.index);
    push_leb128(&mut bytes, registry.subindex);
    bytes.extend_from_slice(&token.to_le_bytes());
    let once = crypto.hash_sha2_256(&bytes).0;
    let twice = crypto.hash_sha2_256(&once).0;
    bytes.extend_from_slice(&twice[..4]);
    base58(&bytes)
}

fn push_leb128(out: &mut Vec<u8>, mut value: u64) {
    loop {
        let byte = (value & 0x7f) as u8;
        value >>= 7;
        if value == 0 {
            out.push(byte);
            return;
        }
        out.push(byte | 0x80);
    }
}

/// Base58 of bytes that do not start with zero, which the version byte guarantees.
fn base58(bytes: &[u8]) -> Vec<u8> {
    const ALPHABET: &[u8; 58] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let mut digits: Vec<u8> = Vec::new();
    for &byte in bytes {
        let mut carry = u32::from(byte);
        for digit in digits.iter_mut() {
            carry += u32::from(*digit) << 8;
            *digit = (carry % 58) as u8;
            carry /= 58;
        }
        while carry > 0 {
            digits.push((carry % 58) as u8);
            carry /= 58;
        }
    }
    digits.iter().rev().map(|&d| ALPHABET[usize::from(d)]).collect()
}
