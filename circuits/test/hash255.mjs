// Poseidon255 hash2 in JS, computed via the compiled poseidon2 circuit's own
// witness calculator. This guarantees byte-for-byte parity with the circuits
// (same BLS12-381 constants) without re-implementing Poseidon in JS.
//
// Requires `circuits/build/poseidon2/poseidon2_js/` to exist (test.sh builds it).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const JS_DIR = join(HERE, "..", "build", "poseidon2", "poseidon2_js");

let _wc = null;
async function calculator() {
  if (_wc) return _wc;
  const builder = require(join(JS_DIR, "witness_calculator.js"));
  const wasm = readFileSync(join(JS_DIR, "poseidon2.wasm"));
  _wc = await builder(wasm);
  return _wc;
}

// hash2(a, b) -> decimal string of the Poseidon255 output (witness index 1).
export async function hash2(a, b) {
  const wc = await calculator();
  const w = await wc.calculateWitness({ a: BigInt(a), b: BigInt(b) }, false);
  return w[1].toString();
}
