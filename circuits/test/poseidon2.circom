pragma circom 2.1.6;
// Standalone 2-input Poseidon255, compiled so JS/fixtures can compute the exact
// same hash the circuits use (via its witness calculator) — no constant porting.
include "../lib/commitment.circom";
component main = Hash2();
