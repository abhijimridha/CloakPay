pragma circom 2.1.6;

// DISCLOSURE (C6) — THE MOAT.
// An auditor holds the per-note openings (the "view keys" = blindings). The
// prover demonstrates that a set of PUBLIC, on-chain-anchored commitments opens
// to amounts that sum to `claimedTotal` — WITHOUT revealing any amount.
//   * Payroll mode:     Σ amount[i] == claimedTotal  over the batch.
//   * Single-note mode: pad unused slots with the zero-note; claimedTotal is the
//                       single invoice amount.
// Soundness: each public commitment[i] is bound to its private opening via
// Poseidon (collision-resistant), so the amounts — and therefore their sum — are
// pinned. A false claimedTotal cannot satisfy the final constraint. Amounts
// never appear among the public signals.
include "lib/commitment.circom";

template Disclosure(N) {
    signal input amount[N];        // private
    signal input pk[N];            // private
    signal input blinding[N];      // private
    signal input commitments[N];   // public
    signal input claimedTotal;     // public

    component cm[N];
    signal partial[N + 1];
    partial[0] <== 0;

    for (var i = 0; i < N; i++) {
        cm[i] = Commitment();
        cm[i].amount   <== amount[i];
        cm[i].pk       <== pk[i];
        cm[i].blinding <== blinding[i];

        // bind the public commitment to the private opening
        cm[i].commitment === commitments[i];

        partial[i + 1] <== partial[i] + amount[i];
    }

    partial[N] === claimedTotal;
}

component main {public [commitments, claimedTotal]} = Disclosure(4);
