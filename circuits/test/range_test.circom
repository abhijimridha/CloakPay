pragma circom 2.1.6;
// Wrapper to exercise the 64-bit range gadget in isolation (C3).
// Positive: in < 2^64 generates a witness. Negative: in >= 2^64 fails witness.
include "../lib/range.circom";
component main = RangeCheck64();
