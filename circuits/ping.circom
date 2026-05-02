pragma circom 2.1.6;

// Toy circuit that exercises the compile harness + Poseidon255 (BLS12-381).
// Proves knowledge of a preimage `in` whose Hash2(in, 0) equals `out`.
include "lib/commitment.circom";

template Ping() {
    signal input in;
    signal output out;

    component h = Hash2();
    h.a <== in;
    h.b <== 0;
    out <== h.out;
}

component main = Ping();
