pragma circom 2.1.6;

// PAYROLL BATCH (C4) — capacity 2^depth notes.
// Proves, for a batch the employer is funding:
//   * conservation:  Σ amount[i] == fundedTotal   (no money created/destroyed)
//   * range:         each amount[i] is a valid 64-bit value (no overflow/negatives)
//   * well-formed:   commitment[i] == Poseidon(amount, pk, blinding)
// Outputs the per-note commitments and the batch Merkle root (both public).
// Unused slots carry amount=pk=blinding=0 (contribute 0 to the sum).
include "lib/commitment.circom";
include "lib/range.circom";
include "lib/merkle.circom";

template PayrollBatch(depth) {
    var N = 1 << depth;

    signal input fundedTotal;          // public
    signal input amount[N];            // private
    signal input pk[N];                // private
    signal input blinding[N];          // private

    signal output commitments[N];      // public (circuit outputs)
    signal output root;                // public

    component rc[N];
    component cm[N];
    signal partial[N + 1];
    partial[0] <== 0;

    for (var i = 0; i < N; i++) {
        rc[i] = RangeCheck64();
        rc[i].in <== amount[i];

        cm[i] = Commitment();
        cm[i].amount   <== amount[i];
        cm[i].pk       <== pk[i];
        cm[i].blinding <== blinding[i];
        commitments[i] <== cm[i].commitment;

        partial[i + 1] <== partial[i] + amount[i];
    }

    // conservation
    partial[N] === fundedTotal;

    // batch Merkle root over the commitments
    component tree = MerkleRoot(depth);
    for (var i = 0; i < N; i++) {
        tree.leaves[i] <== commitments[i];
    }
    root <== tree.root;
}

component main {public [fundedTotal]} = PayrollBatch(2);
