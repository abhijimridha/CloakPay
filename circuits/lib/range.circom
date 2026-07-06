pragma circom 2.1.6;

// 64-bit range check. Num2Bits(n) is fully constrained: it forces `in` to have
// a valid n-bit decomposition, which holds iff 0 <= in < 2^n. A negative value
// (i.e. p - k in the field) needs >64 bits, so the witness fails to generate —
// exactly the "out-of-range input fails" gate required by the plan.
include "comparators.circom"; // re-exports bitify.circom -> Num2Bits

template RangeCheck64() {
    signal input in;
    component n2b = Num2Bits(64);
    n2b.in <== in;
}

// Parametric variant for reuse.
template RangeCheckN(nBits) {
    signal input in;
    component n2b = Num2Bits(nBits);
    n2b.in <== in;
}
