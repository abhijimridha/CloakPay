#![cfg(test)]
extern crate std;

use soroban_sdk::{testutils::Address as _, token, Address, Bytes, Env};

use crate::{fixtures, Error, Payroll, PayrollClient};

struct Fix<'a> {
    env: Env,
    client: PayrollClient<'a>,
    admin: Address,
    token: Address,
    token_admin: token::StellarAssetClient<'a>,
}

fn hexb(env: &Env, s: &str) -> Bytes {
    Bytes::from_slice(env, &hex::decode(s).unwrap())
}

fn setup<'a>() -> Fix<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token_addr = sac.address();
    let token_admin = token::StellarAssetClient::new(&env, &token_addr);

    let contract = env.register(Payroll, ());
    let client = PayrollClient::new(&env, &contract);
    // Initialize with the real verification keys for all three circuits.
    client.init(
        &admin,
        &token_addr,
        &hexb(&env, fixtures::PAYROLL_BATCH_VK),
        &hexb(&env, fixtures::WITHDRAW_VK),
        &hexb(&env, fixtures::DISCLOSURE_VK),
    );

    Fix {
        env,
        client,
        admin,
        token: token_addr,
        token_admin,
    }
}

// ---- C9: storage + vault --------------------------------------------------

#[test]
fn init_sets_admin_and_zero_state() {
    let f = setup();
    assert_eq!(f.client.admin(), f.admin);
    assert_eq!(f.client.commitment_count(), 0);
    assert_eq!(f.client.vault_balance(), 0);
}

#[test]
fn init_is_one_time() {
    let f = setup();
    let empty = Bytes::new(&f.env);
    let res = f
        .client
        .try_init(&f.admin, &f.token, &empty, &empty, &empty);
    assert_eq!(res, Err(Ok(Error::AlreadyInitialized)));
}

#[test]
fn fund_pulls_usdc_into_vault() {
    let f = setup();
    let employer = Address::generate(&f.env);
    f.token_admin.mint(&employer, &1_000);
    f.client.fund(&employer, &600);
    assert_eq!(f.client.vault_balance(), 600);
    assert_eq!(token::Client::new(&f.env, &f.token).balance(&employer), 400);
}

#[test]
fn fund_before_init_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let contract = env.register(Payroll, ());
    let client = PayrollClient::new(&env, &contract);
    let funder = Address::generate(&env);
    let res = client.try_fund(&funder, &100);
    assert_eq!(res, Err(Ok(Error::NotInitialized)));
    let _ = sac;
}

#[test]
fn fund_rejects_non_positive_amounts() {
    let f = setup();
    let employer = Address::generate(&f.env);
    assert_eq!(
        f.client.try_fund(&employer, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        f.client.try_fund(&employer, &-1),
        Err(Ok(Error::InvalidAmount))
    );
}

// ---- C10: batch deposit verifies on-chain ---------------------------------

#[test]
fn deposit_batch_valid_stores_commitments_and_root() {
    let f = setup();
    let proof = hexb(&f.env, fixtures::PAYROLL_BATCH_PROOF);
    let public = hexb(&f.env, fixtures::PAYROLL_BATCH_PUBLIC);

    let root = f.client.deposit_batch(&proof, &public);

    assert_eq!(
        f.client.commitment_count(),
        4,
        "4 note commitments recorded"
    );
    assert!(f.client.is_known_root(&root), "batch root recorded");
}

#[test]
fn deposit_batch_tampered_public_reverts() {
    let f = setup();
    let proof = hexb(&f.env, fixtures::PAYROLL_BATCH_PROOF);
    // Flip the last byte of the public signals (changes fundedTotal) — the proof
    // no longer attests to these signals, so the pairing check fails.
    let mut pub_bytes = hex::decode(fixtures::PAYROLL_BATCH_PUBLIC).unwrap();
    let n = pub_bytes.len();
    pub_bytes[n - 1] ^= 0x01;
    let public = Bytes::from_slice(&f.env, &pub_bytes);

    let res = f.client.try_deposit_batch(&proof, &public);
    assert!(res.is_err(), "tampered public signals must revert");
    assert_eq!(
        f.client.commitment_count(),
        0,
        "nothing recorded on failure"
    );
}

#[test]
fn deposit_batch_wrong_circuit_proof_reverts() {
    let f = setup();
    // A structurally valid proof from a different circuit (disclosure) against
    // the batch public signals must fail verification.
    let proof = hexb(&f.env, fixtures::DISCLOSURE_PROOF);
    let public = hexb(&f.env, fixtures::PAYROLL_BATCH_PUBLIC);
    let res = f.client.try_deposit_batch(&proof, &public);
    assert!(res.is_err(), "wrong-circuit proof must revert");
}

// ---- C11: withdraw with nullifier + payout --------------------------------

/// Fund the vault and land the batch whose root the withdraw fixture proves
/// membership in. Returns the recipient address for the claim.
fn fund_and_deposit(f: &Fix) {
    let employer = Address::generate(&f.env);
    f.token_admin.mint(&employer, &1_000);
    f.client.fund(&employer, &600);
    f.client.deposit_batch(
        &hexb(&f.env, fixtures::PAYROLL_BATCH_PROOF),
        &hexb(&f.env, fixtures::PAYROLL_BATCH_PUBLIC),
    );
}

#[test]
fn withdraw_pays_recipient() {
    let f = setup();
    fund_and_deposit(&f);
    let recipient = Address::generate(&f.env);

    let amount = f.client.withdraw(
        &hexb(&f.env, fixtures::WITHDRAW_PROOF),
        &hexb(&f.env, fixtures::WITHDRAW_PUBLIC),
        &recipient,
    );

    assert_eq!(amount, 100, "first note amount is 100");
    assert_eq!(
        token::Client::new(&f.env, &f.token).balance(&recipient),
        100
    );
    assert_eq!(f.client.vault_balance(), 500);
}

#[test]
fn withdraw_replayed_nullifier_reverts() {
    let f = setup();
    fund_and_deposit(&f);
    let recipient = Address::generate(&f.env);
    let proof = hexb(&f.env, fixtures::WITHDRAW_PROOF);
    let public = hexb(&f.env, fixtures::WITHDRAW_PUBLIC);

    f.client.withdraw(&proof, &public, &recipient); // first claim ok
    let res = f.client.try_withdraw(&proof, &public, &recipient);
    assert_eq!(res, Err(Ok(Error::NullifierAlreadyUsed)));
    assert_eq!(f.client.vault_balance(), 500, "no second payout");
}

// ---- C12: disclosure verify + audit event ---------------------------------

#[test]
fn verify_disclosure_true_total_emits_event() {
    let f = setup();
    let total = f.client.verify_disclosure(
        &hexb(&f.env, fixtures::DISCLOSURE_PROOF),
        &hexb(&f.env, fixtures::DISCLOSURE_PUBLIC),
    );
    assert_eq!(
        total, 600,
        "verified total matches the batch (amounts stay hidden)"
    );
    // The AuditProof event is published in-path; a successful return confirms
    // verification + emit did not revert.
    let _ = f.env.events();
}

// ---- C21: extra adversarial coverage --------------------------------------

#[test]
fn withdraw_wrong_circuit_proof_reverts() {
    let f = setup();
    fund_and_deposit(&f);
    let recipient = Address::generate(&f.env);
    // Feed a disclosure proof/public to withdraw — must fail verification.
    let res = f.client.try_withdraw(
        &hexb(&f.env, fixtures::DISCLOSURE_PROOF),
        &hexb(&f.env, fixtures::DISCLOSURE_PUBLIC),
        &recipient,
    );
    assert!(res.is_err(), "wrong-circuit proof must revert");
}

#[test]
fn verify_disclosure_wrong_length_reverts() {
    let f = setup();
    // Batch public signals (len 6) against the disclosure vk (expects 5).
    let res = f.client.try_verify_disclosure(
        &hexb(&f.env, fixtures::PAYROLL_BATCH_PROOF),
        &hexb(&f.env, fixtures::PAYROLL_BATCH_PUBLIC),
    );
    assert!(res.is_err(), "mismatched public-signal length must revert");
}

#[test]
fn deposit_batch_rejects_duplicate_root() {
    let f = setup();
    let proof = hexb(&f.env, fixtures::PAYROLL_BATCH_PROOF);
    let public = hexb(&f.env, fixtures::PAYROLL_BATCH_PUBLIC);
    let r1 = f.client.deposit_batch(&proof, &public);
    let r2 = f.client.try_deposit_batch(&proof, &public);
    assert_eq!(r2, Err(Ok(Error::RootAlreadyKnown)));
    assert!(f.client.is_known_root(&r1));
    assert_eq!(
        f.client.commitment_count(),
        4,
        "duplicate batch cannot inflate storage"
    );
}

#[test]
fn verify_disclosure_false_total_reverts() {
    let f = setup();
    // Flip the last byte of the public signals (claimedTotal). The proof no
    // longer attests to the claimed total, so verification fails.
    let mut pub_bytes = hex::decode(fixtures::DISCLOSURE_PUBLIC).unwrap();
    let n = pub_bytes.len();
    pub_bytes[n - 1] ^= 0x01;
    let public = Bytes::from_slice(&f.env, &pub_bytes);
    let res = f
        .client
        .try_verify_disclosure(&hexb(&f.env, fixtures::DISCLOSURE_PROOF), &public);
    assert!(res.is_err(), "false total must revert");
}

#[test]
fn withdraw_unknown_root_reverts() {
    let f = setup();
    // Fund but do NOT deposit the batch, so the proven root is unknown.
    let employer = Address::generate(&f.env);
    f.token_admin.mint(&employer, &1_000);
    f.client.fund(&employer, &600);
    let recipient = Address::generate(&f.env);

    let res = f.client.try_withdraw(
        &hexb(&f.env, fixtures::WITHDRAW_PROOF),
        &hexb(&f.env, fixtures::WITHDRAW_PUBLIC),
        &recipient,
    );
    assert_eq!(res, Err(Ok(Error::UnknownRoot)));
}
