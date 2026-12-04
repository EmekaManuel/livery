//! A stand-in for the CIS-8 and CIS-8004 registries in the Ledger's tests. It answers each
//! query with bytes chosen at creation, so the tests can replay what testnet really returns.
#![no_std]
use concordium_std::*;

#[derive(Serialize, SchemaType)]
pub struct Answers {
    pub owner_of_key: Vec<u8>,
    pub agent_of: Vec<u8>,
    pub balance_of: Vec<u8>,
}

/// Bytes returned as they are, with no length in front.
pub struct Raw(Vec<u8>);

impl Serial for Raw {
    fn serial<W: Write>(&self, out: &mut W) -> Result<(), W::Err> {
        out.write_all(&self.0)
    }
}

#[init(contract = "mock_registry", parameter = "Answers")]
fn init(ctx: &InitContext, _builder: &mut StateBuilder) -> InitResult<Answers> {
    Ok(ctx.parameter_cursor().get()?)
}

#[receive(contract = "mock_registry", name = "ownerOfKey")]
fn owner_of_key(_ctx: &ReceiveContext, host: &Host<Answers>) -> ReceiveResult<Raw> {
    Ok(Raw(host.state().owner_of_key.clone()))
}

#[receive(contract = "mock_registry", name = "agentOf")]
fn agent_of(_ctx: &ReceiveContext, host: &Host<Answers>) -> ReceiveResult<Raw> {
    Ok(Raw(host.state().agent_of.clone()))
}

#[receive(contract = "mock_registry", name = "balanceOf")]
fn balance_of(_ctx: &ReceiveContext, host: &Host<Answers>) -> ReceiveResult<Raw> {
    Ok(Raw(host.state().balance_of.clone()))
}
