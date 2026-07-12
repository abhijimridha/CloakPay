#![no_std]
//! Cloakpay payroll vault.
//!
//! Holds USDC and releases it only against valid Groth16 (BLS12-381) proofs:
//!   - `deposit_batch` records hidden-amount note commitments + a batch Merkle
//!     root once a payroll_batch proof verifies (Σ amounts == funded total).
//!   - `withdraw` pays a recipient once a withdraw proof verifies (membership +
//!     unused nullifier).
//!   - `verify_disclosure` proves a total to an auditor without revealing amounts.
//!
//! Proofs are verified in-process via the `zk` crate (BLS12-381 host functions),
//! whose logic matches the standalone `verifier` contract.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, crypto::bls12_381::Fr, symbol_short,
    token, Address, Bytes, BytesN, Env, Vec,
};
use zk::{Groth16Verifier, Proof, PublicSignals, VerificationKey};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    ProofInvalid = 3,
    UnknownRoot = 4,
    NullifierAlreadyUsed = 5,
    MalformedPublicSignals = 6,
    InvalidAmount = 7,
    RootAlreadyKnown = 8,
    StorageOverflow = 9,
    InvalidConfiguration = 10,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Token,
    VkBatch,
    VkWithdraw,
    VkDisclosure,
    CommitmentCount,
    Commitment(u32),
    Root(BytesN<32>),
    Nullifier(BytesN<32>),
}

#[contract]
pub struct Payroll;

#[contractimpl]
impl Payroll {
    /// One-time initialization. `vk_*` are the Soroban-encoded Groth16
    /// verification keys for each circuit (see scripts/gen-fixtures.sh / circom2soroban).
    pub fn init(
        env: Env,
        admin: Address,
        token: Address,
        vk_batch: Bytes,
        vk_withdraw: Bytes,
        vk_disclosure: Bytes,
    ) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        if vk_batch.is_empty() || vk_withdraw.is_empty() || vk_disclosure.is_empty() {
            return Err(Error::InvalidConfiguration);
        }
        let s = env.storage().instance();
        s.set(&DataKey::Admin, &admin);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::VkBatch, &vk_batch);
        s.set(&DataKey::VkWithdraw, &vk_withdraw);
        s.set(&DataKey::VkDisclosure, &vk_disclosure);
        s.set(&DataKey::CommitmentCount, &0u32);
        Ok(())
    }

    /// Employer funds the vault by transferring USDC into the contract.
    pub fn fund(env: Env, from: Address, amount: i128) -> Result<(), Error> {
        Self::require_init(&env)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        from.require_auth();
        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(&env, &token).transfer(&from, env.current_contract_address(), &amount);
        Ok(())
    }

    /// Current USDC balance held by the vault.
    pub fn vault_balance(env: Env) -> i128 {
        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(&env, &token).balance(&env.current_contract_address())
    }

    /// Verify a payroll_batch proof and, on success, record its note
    /// commitments and batch Merkle root on-chain. A tampered proof reverts.
    /// Public signals (snarkjs order): [c0, c1, c2, c3, root, fundedTotal].
    pub fn deposit_batch(
        env: Env,
        proof: Bytes,
        public_signals: Bytes,
    ) -> Result<BytesN<32>, Error> {
        Self::require_init(&env)?;
        let signals = Self::verify_with(&env, DataKey::VkBatch, &proof, &public_signals)?;
        if signals.len() != 6 {
            return Err(Error::MalformedPublicSignals);
        }
        for i in 0..4u32 {
            let c = Self::fr_to_bytesn(&env, &signals.get(i).unwrap());
            Self::store_commitment(&env, c)?;
        }
        let root = Self::fr_to_bytesn(&env, &signals.get(4).unwrap());
        if env.storage().persistent().has(&DataKey::Root(root.clone())) {
            return Err(Error::RootAlreadyKnown);
        }
        env.storage()
            .persistent()
            .set(&DataKey::Root(root.clone()), &true);
        // TODO: migrate to the #[contractevent] macro (soroban-sdk deprecated
        // Events::publish in favor of it); tracked separately from CI/CD work.
        #[allow(deprecated)]
        env.events()
            .publish((symbol_short!("batch"),), root.clone());
        Ok(root)
    }

    /// Verify a withdraw proof (Merkle membership under a known batch root +
    /// fresh nullifier) and pay `recipient` the proven amount in USDC.
    /// Public signals are ordered by circuit signal index (snarkjs convention):
    /// [amount, root, nullifier, recipient_field].
    /// The on-chain `recipient` authorizes the payout; `recipient_field` is
    /// informational (see README "what's mocked").
    pub fn withdraw(
        env: Env,
        proof: Bytes,
        public_signals: Bytes,
        recipient: Address,
    ) -> Result<i128, Error> {
        Self::require_init(&env)?;
        let signals = Self::verify_with(&env, DataKey::VkWithdraw, &proof, &public_signals)?;
        if signals.len() != 4 {
            return Err(Error::MalformedPublicSignals);
        }
        let amount = Self::fr_to_u128(&signals.get(0).unwrap()) as i128;
        let root = Self::fr_to_bytesn(&env, &signals.get(1).unwrap());
        if !env.storage().persistent().has(&DataKey::Root(root)) {
            return Err(Error::UnknownRoot);
        }
        let nullifier = Self::fr_to_bytesn(&env, &signals.get(2).unwrap());
        if env
            .storage()
            .persistent()
            .has(&DataKey::Nullifier(nullifier.clone()))
        {
            return Err(Error::NullifierAlreadyUsed);
        }

        recipient.require_auth();
        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(&env, &token).transfer(
            &env.current_contract_address(),
            &recipient,
            &amount,
        );
        env.storage()
            .persistent()
            .set(&DataKey::Nullifier(nullifier), &true);
        // TODO: migrate to the #[contractevent] macro; see note in deposit_batch.
        #[allow(deprecated)]
        env.events().publish((symbol_short!("withdraw"),), amount);
        Ok(amount)
    }

    /// Verify a disclosure proof — that a set of (public) note commitments opens
    /// to amounts summing to `claimedTotal` — WITHOUT revealing any amount, and
    /// emit an `AuditProof` event anchoring the verified total on-chain.
    /// Public signals: [commitment0..3, claimedTotal]. A false total reverts.
    pub fn verify_disclosure(env: Env, proof: Bytes, public_signals: Bytes) -> Result<i128, Error> {
        Self::require_init(&env)?;
        let signals = Self::verify_with(&env, DataKey::VkDisclosure, &proof, &public_signals)?;
        if signals.len() != 5 {
            return Err(Error::MalformedPublicSignals);
        }
        let claimed_total = Self::fr_to_u128(&signals.get(4).unwrap()) as i128;
        // TODO: migrate to the #[contractevent] macro; see note in deposit_batch.
        #[allow(deprecated)]
        env.events().publish(
            (symbol_short!("audit"), symbol_short!("total")),
            claimed_total,
        );
        Ok(claimed_total)
    }

    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }

    /// Number of note commitments recorded across all batches.
    pub fn commitment_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::CommitmentCount)
            .unwrap_or(0)
    }

    /// Whether a batch Merkle root has been recorded on-chain.
    pub fn is_known_root(env: Env, root: BytesN<32>) -> bool {
        env.storage().persistent().has(&DataKey::Root(root))
    }

    /// Whether a nullifier has already been spent.
    pub fn is_nullifier_used(env: Env, nullifier: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Nullifier(nullifier))
    }

    // ---- internal helpers -------------------------------------------------

    fn require_init(env: &Env) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            Ok(())
        } else {
            Err(Error::NotInitialized)
        }
    }

    /// Verify a Groth16 proof against the stored vk for `vk_key`, returning the
    /// public signals on success. Reverts (Err) on any verification failure.
    fn verify_with(
        env: &Env,
        vk_key: DataKey,
        proof_bytes: &Bytes,
        public_bytes: &Bytes,
    ) -> Result<Vec<Fr>, Error> {
        let vk_bytes: Bytes = env
            .storage()
            .instance()
            .get(&vk_key)
            .ok_or(Error::NotInitialized)?;
        let vk = VerificationKey::from_bytes(env, &vk_bytes).map_err(|_| Error::ProofInvalid)?;
        let proof = Proof::from_bytes(env, proof_bytes);
        let public = PublicSignals::from_bytes(env, public_bytes);
        let ok = Groth16Verifier::verify_proof(env, vk, proof, &public.pub_signals)
            .map_err(|_| Error::ProofInvalid)?;
        if !ok {
            return Err(Error::ProofInvalid);
        }
        Ok(public.pub_signals)
    }

    /// Field element -> 32-byte big-endian id (commitment / root / nullifier key).
    fn fr_to_bytesn(env: &Env, fr: &Fr) -> BytesN<32> {
        let mut arr = [0u8; 32];
        fr.to_u256().to_be_bytes().copy_into_slice(&mut arr);
        BytesN::from_array(env, &arr)
    }

    /// Field element -> u128 (low 128 bits). Circuit range-checks keep amounts < 2^64.
    #[allow(dead_code)]
    fn fr_to_u128(fr: &Fr) -> u128 {
        let mut arr = [0u8; 32];
        fr.to_u256().to_be_bytes().copy_into_slice(&mut arr);
        let mut lo = [0u8; 16];
        lo.copy_from_slice(&arr[16..32]);
        u128::from_be_bytes(lo)
    }

    fn store_commitment(env: &Env, commitment: BytesN<32>) -> Result<(), Error> {
        let count: u32 = env
            .storage()
            .instance()
            .get(&DataKey::CommitmentCount)
            .unwrap_or(0);
        env.storage()
            .persistent()
            .set(&DataKey::Commitment(count), &commitment);
        let next = count.checked_add(1).ok_or(Error::StorageOverflow)?;
        env.storage()
            .instance()
            .set(&DataKey::CommitmentCount, &next);
        Ok(())
    }

    #[allow(dead_code)]
    fn read_commitments(env: &Env) -> Vec<BytesN<32>> {
        let count: u32 = Self::commitment_count(env.clone());
        let mut out = Vec::new(env);
        for i in 0..count {
            if let Some(c) = env.storage().persistent().get(&DataKey::Commitment(i)) {
                out.push_back(c);
            }
        }
        out
    }
}

#[cfg(test)]
mod fixtures;
mod test;
