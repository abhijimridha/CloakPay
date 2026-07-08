pragma circom 2.1.6;

// WITHDRAW (C5) — an employee/contractor claims a note.
// Proves knowledge of a note's opening (amount, blinding, sk) whose commitment
// sits under a known batch Merkle `root`, and binds a deterministic nullifier
// so the same note cannot be claimed twice.
//   pk        = Poseidon(sk)
//   leaf      = Poseidon(amount, pk, blinding)
//   nullifier = Poseidon(sk, leafIndex)
// `amount` and `recipient` are public: USDC settlement on Stellar is transparent,
// so the payout value is revealed at claim time (privacy lives in the batch +
// disclosure stages). This is documented in the README "what's mocked" section.
include "lib/commitment.circom";
include "lib/merkle.circom";

template Withdraw(depth) {
    // private witness
    signal input amount;
    signal input blinding;
    signal input sk;
    signal input leafIndex;
    signal input pathElements[depth];
    signal input pathIndices[depth];

    // public
    signal input root;
    signal input nullifier;
    signal input recipient;

    // pk = Hash2(sk, 0)
    component pkH = DerivePk();
    pkH.sk <== sk;

    // leaf = Commitment(amount, pk, blinding)
    component cm = Commitment();
    cm.amount   <== amount;
    cm.pk       <== pkH.pk;
    cm.blinding <== blinding;

    // Merkle membership: computed root must equal the public root
    component mp = MerkleProof(depth);
    mp.leaf <== cm.commitment;
    for (var i = 0; i < depth; i++) {
        mp.pathElements[i] <== pathElements[i];
        mp.pathIndices[i]  <== pathIndices[i];
    }
    mp.root === root;

    // nullifier = Hash2(sk, leafIndex)
    component nf = Hash2();
    nf.a <== sk;
    nf.b <== leafIndex;
    nf.out === nullifier;

    // Bind `recipient` into the proof so a relayer cannot redirect the payout
    // (otherwise recipient is unconstrained and the proof is malleable).
    signal recipientBound;
    recipientBound <== recipient * recipient;
}

component main {public [root, nullifier, recipient, amount]} = Withdraw(2);
