pragma circom 2.1.6;

// Cloakpay hashing primitives over BLS12-381, built on Poseidon255 (the only
// hash compatible with Soroban's BLS12-381 verifier). Everything reduces to a
// single 2-input Poseidon (Hash2), so the JS/Rust mirrors only need one hash.
//   pk         = Hash2(sk, 0)
//   commitment = Hash2( Hash2(amount, pk), blinding )
//   nullifier  = Hash2(sk, leafIndex)
include "poseidon255.circom";

template Hash2() {
    signal input a;
    signal input b;
    signal output out;
    component h = Poseidon255(2);
    h.in[0] <== a;
    h.in[1] <== b;
    out <== h.out;
}

template DerivePk() {
    signal input sk;
    signal output pk;
    component h = Hash2();
    h.a <== sk;
    h.b <== 0;
    pk <== h.out;
}

template Commitment() {
    signal input amount;
    signal input pk;
    signal input blinding;
    signal output commitment;

    component h1 = Hash2();
    h1.a <== amount;
    h1.b <== pk;

    component h2 = Hash2();
    h2.a <== h1.out;
    h2.b <== blinding;

    commitment <== h2.out;
}
