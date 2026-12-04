//! The Ledger run against stand-in registries that replay real testnet answers.
//!
//! Build both modules first, see ../ledger/README.md.
mod captured;

use captured::*;
use concordium_smart_contract_testing::*;
use ed25519_dalek::{Signer as _, SigningKey};
use sha2::{Digest, Sha256};

const SELLER: AccountAddress = AccountAddress([7; 32]);
const NOW: u64 = 1_800_000_000;
const SCOUT: u64 = 1742;

const NOT_AGENT_OWNER: i32 = -8;
const EMPTY_BATCH: i32 = -4;
const ALREADY_RESOLVED: i32 = -7;
const NOT_THIS_BADGE: i32 = -10;
const OUT_OF_TIME: i32 = -11;
const UNSUPPORTED_KEY: i32 = -12;
const BAD_SIGNATURE: i32 = -13;
const KEY_NOT_BOUND: i32 = -14;
const NOT_IMPERSONATION: i32 = -15;
const ALREADY_PROVEN: i32 = -16;

fn bytes(hex: &str) -> Vec<u8> {
    hex::decode(hex).unwrap()
}

fn replace(mut record: Vec<u8>, from: &str, to: &[u8]) -> Vec<u8> {
    let from = bytes(from);
    let at = record.windows(from.len()).position(|w| w == from).expect("key in record");
    record[at..at + to.len()].copy_from_slice(to);
    record
}

fn sized(out: &mut Vec<u8>, value: &[u8]) {
    out.extend((value.len() as u32).to_le_bytes());
    out.extend(value);
}

fn attacker() -> SigningKey {
    SigningKey::from_bytes(&[42; 32])
}

fn public(key: &SigningKey) -> [u8; 32] {
    key.verifying_key().to_bytes()
}

/// mallory's real registration, with a key these tests can sign with.
fn mallory_binding() -> Vec<u8> {
    replace(bytes(OWNER_OF_KEY_MALLORY), MALLORY_KEY, &public(&attacker()))
}

fn badge(registry: ContractAddress, token: u64) -> String {
    let leb128 = |out: &mut Vec<u8>, mut v: u64| loop {
        let byte = (v & 0x7f) as u8;
        v >>= 7;
        out.push(if v == 0 { byte } else { byte | 0x80 });
        if v == 0 {
            break;
        }
    };
    let mut data = vec![2];
    leb128(&mut data, registry.index);
    leb128(&mut data, registry.subindex);
    data.extend(token.to_le_bytes());
    bs58::encode(data).with_check().into_string()
}

struct World {
    chain: Chain,
    ledger: ContractAddress,
    registry: ContractAddress,
}

fn init(chain: &mut Chain, module: ModuleReference, name: &str, parameter: Vec<u8>) -> ContractAddress {
    chain
        .contract_init(
            Signer::with_one_key(),
            SELLER,
            Energy::from(30_000),
            InitContractPayload {
                mod_ref: module,
                init_name: OwnedContractName::new_unchecked(format!("init_{name}")),
                param: OwnedParameter::new_unchecked(parameter),
                amount: Amount::zero(),
            },
        )
        .expect("init")
        .contract_address
}

fn deploy(chain: &mut Chain, path: &str) -> ModuleReference {
    let module = module_load_v1(path).expect("build the contract modules first");
    chain.module_deploy_v1(Signer::with_one_key(), SELLER, module).expect("deploy").module_reference
}

/// A Ledger whose two registries answer with the given bytes.
fn world(binding: Vec<u8>, agent: Vec<u8>, balance: Vec<u8>, caller: AccountAddress) -> World {
    let mut chain = Chain::builder().block_time(Timestamp::from_timestamp_millis(NOW * 1000)).build().unwrap();
    chain.create_account(Account::new(SELLER, Amount::from_ccd(1_000_000)));
    chain.create_account(Account::new(caller, Amount::from_ccd(1_000_000)));
    let mock = deploy(&mut chain, "../mock-registry/dist/livery_mock_registry.wasm.v1");
    let ledger = deploy(&mut chain, "../ledger/dist/livery_ledger.wasm.v1");
    let mut answers = Vec::new();
    for answer in [&binding, &agent, &balance] {
        sized(&mut answers, answer);
    }
    let registry = init(&mut chain, mock, "mock_registry", answers.clone());
    let keys = init(&mut chain, mock, "mock_registry", answers);
    let mut parameter = Vec::new();
    for address in [registry, keys] {
        parameter.extend(address.index.to_le_bytes());
        parameter.extend(address.subindex.to_le_bytes());
    }
    let ledger = init(&mut chain, ledger, "livery_ledger", parameter);
    World { chain, ledger, registry }
}

fn accusing() -> World {
    world(mallory_binding(), bytes(AGENT_OF_SCOUT), vec![1, 0, 0], SELLER)
}

impl World {
    fn call(&mut self, sender: AccountAddress, entrypoint: &str, parameter: Vec<u8>) -> Result<Vec<u8>, i32> {
        self.chain
            .contract_update(
                Signer::with_one_key(),
                sender,
                Address::Account(sender),
                Energy::from(100_000),
                UpdateContractPayload {
                    address: self.ledger,
                    receive_name: OwnedReceiveName::new_unchecked(format!("livery_ledger.{entrypoint}")),
                    message: OwnedParameter::new_unchecked(parameter),
                    amount: Amount::zero(),
                },
            )
            .map(|ok| ok.return_value)
            .map_err(|error| error.reject_code().expect("a rejection by the contract"))
    }

    fn incident(&mut self, id: u64) -> Vec<u8> {
        self.call(SELLER, "getIncident", id.to_le_bytes().to_vec()).unwrap()
    }

    fn message(&self, expiry: u64) -> String {
        format!("livery-handshake/v2|{}|nonce|api.datadesk.dev|GET|/v1/market-brief|{expiry}", badge(self.registry, SCOUT))
    }

    fn prove(&mut self, proof: Proof) -> Result<Vec<u8>, i32> {
        self.call(SELLER, "proveImpersonation", proof.parameter())
    }
}

struct Proof {
    key_type: &'static str,
    public_key: [u8; 32],
    message: String,
    signature: [u8; 64],
}

impl Proof {
    fn signed(message: String) -> Self {
        let key = attacker();
        let signature = key.sign(message.as_bytes()).to_bytes();
        Proof { key_type: "ed25519", public_key: public(&key), message, signature }
    }

    fn parameter(&self) -> Vec<u8> {
        let mut out = SCOUT.to_le_bytes().to_vec();
        sized(&mut out, b"solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1");
        sized(&mut out, self.key_type.as_bytes());
        sized(&mut out, &self.public_key);
        out.extend((self.message.len() as u16).to_le_bytes());
        out.extend(self.message.as_bytes());
        out.extend(self.signature);
        out
    }
}

#[test]
fn badges_match_the_registry_on_testnet() {
    assert_eq!(badge(ContractAddress::new(12802, 0), SCOUT), "JyP9XmttDjE6wuFaoSvNd");
}

#[test]
fn records_a_proven_impersonation_naming_the_signer() {
    let mut world = accusing();
    let message = world.message(NOW + 60);
    world.prove(Proof::signed(message.clone())).expect("accepted");

    let record = world.incident(0);
    let mallory = &bytes(OWNER_OF_KEY_MALLORY)[1..33];
    assert_eq!(record[0], 1);
    assert_eq!(record[1..9], SCOUT.to_le_bytes());
    assert_eq!(record[9..41], Sha256::digest(message.as_bytes())[..]);
    assert_eq!(record[41], 3, "severity");
    assert_eq!(record[42..74], SELLER.0, "reporter");
    assert_eq!(record[record.len() - 33], 1, "an offender is named");
    assert_eq!(&record[record.len() - 32..], mallory);

    assert_eq!(world.prove(Proof::signed(message)), Err(ALREADY_PROVEN));
}

#[test]
fn refuses_proof_that_does_not_hold() {
    let mut world = accusing();
    let good = world.message(NOW + 60);

    let mut forged = Proof::signed(good.clone());
    forged.signature[0] ^= 1;
    assert_eq!(world.prove(forged), Err(BAD_SIGNATURE));

    let mut other_scheme = Proof::signed(good.clone());
    other_scheme.key_type = "secp256k1-compressed";
    assert_eq!(world.prove(other_scheme), Err(UNSUPPORTED_KEY));

    let other_badge = good.replace(&badge(world.registry, SCOUT), &badge(world.registry, 1));
    assert_eq!(world.prove(Proof::signed(other_badge)), Err(NOT_THIS_BADGE));
    assert_eq!(world.prove(Proof::signed(good.replace("/v2|", "/v1|"))), Err(NOT_THIS_BADGE));

    for expiry in [NOW - 601, NOW + 601] {
        let stale = Proof::signed(world.message(expiry));
        assert_eq!(world.prove(stale), Err(OUT_OF_TIME));
    }
    let id = world.call(SELLER, "counts", Vec::new()).unwrap();
    assert_eq!(id[8..16], 0u64.to_le_bytes(), "nothing was recorded");
}

#[test]
fn accuses_nobody_who_was_entitled_to_the_badge_or_cannot_be_identified() {
    let rejected = |binding: Vec<u8>, agent: Vec<u8>| {
        let mut world = world(binding, agent, vec![1, 0, 0], SELLER);
        let proof = Proof::signed(world.message(NOW + 60));
        world.prove(proof).unwrap_err()
    };
    let mine = public(&attacker());
    let scouts_own = replace(bytes(OWNER_OF_KEY_SCOUT), SCOUT_KEY, &mine);
    assert_eq!(rejected(scouts_own, bytes(AGENT_OF_SCOUT)), NOT_IMPERSONATION);
    let on_record = replace(bytes(AGENT_OF_SCOUT), SCOUT_KEY, &mine);
    assert_eq!(rejected(mallory_binding(), on_record), NOT_IMPERSONATION);
    assert_eq!(rejected(mallory_binding(), vec![0]), NOT_IMPERSONATION);
    assert_eq!(rejected(vec![0], bytes(AGENT_OF_SCOUT)), KEY_NOT_BOUND);
    let mut withdrawn = mallory_binding();
    let status = withdrawn.len() - 9;
    withdrawn[status] = 1;
    assert_eq!(rejected(withdrawn, bytes(AGENT_OF_SCOUT)), KEY_NOT_BOUND);
}

#[test]
fn anchors_receipt_roots() {
    let mut world = accusing();
    let batch = |count: u32| [[9u8; 32].as_slice(), &count.to_le_bytes()].concat();
    assert_eq!(world.call(SELLER, "anchorRoot", batch(0)), Err(EMPTY_BATCH));
    world.call(SELLER, "anchorRoot", batch(3)).unwrap();
    let anchor = world.call(SELLER, "getAnchor", 0u64.to_le_bytes().to_vec()).unwrap();
    assert_eq!(anchor[..33], [[1u8].as_slice(), &[9; 32]].concat());
    assert_eq!(anchor[33..37], 3u32.to_le_bytes());
    assert_eq!(anchor[37..69], SELLER.0);
}

#[test]
fn lets_only_the_holder_of_the_agent_token_resolve_an_incident() {
    let incident = [SCOUT.to_le_bytes().as_slice(), &[5; 32], &[2]].concat();
    let dismiss = [0u64.to_le_bytes().as_slice(), &[0]].concat();
    let owner = AccountAddress([8; 32]);

    let mut stranger = world(vec![0], bytes(AGENT_OF_SCOUT), vec![1, 0, 0], owner);
    stranger.call(SELLER, "fileIncident", incident.clone()).unwrap();
    assert_eq!(stranger.call(owner, "resolveIncident", dismiss.clone()), Err(NOT_AGENT_OWNER));

    let mut holder = world(vec![0], bytes(AGENT_OF_SCOUT), bytes(BALANCE_HELD), owner);
    holder.call(SELLER, "fileIncident", incident).unwrap();
    holder.call(owner, "resolveIncident", dismiss.clone()).unwrap();
    assert_eq!(holder.call(owner, "resolveIncident", dismiss), Err(ALREADY_RESOLVED));
}
