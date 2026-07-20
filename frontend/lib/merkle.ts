"use client";
// Browser-side Poseidon255 + depth-2 Merkle helpers, mirroring the Circom
// gadgets exactly (so client-built proof inputs match in-circuit computation).
// hash2 runs the compiled poseidon2 circuit's witness calculator on its wasm —
// the same trick used for Node fixtures — guaranteeing byte-for-byte parity.

// circom-generated CJS module (no type declarations)
import builder from "./poseidon2_wc.js";

type WitnessCalc = {
  calculateWitness: (input: Record<string, bigint>, san: boolean) => Promise<bigint[]>;
};
let wcPromise: Promise<WitnessCalc> | null = null;

async function calculator(): Promise<WitnessCalc> {
  if (!wcPromise) {
    wcPromise = fetch("/circuits/poseidon2/poseidon2.wasm")
      .then((r) => r.arrayBuffer())
      .then((b) => builder(new Uint8Array(b)) as Promise<WitnessCalc>);
  }
  return wcPromise;
}

type Field = bigint | number | string;

// circom's witness calculator has a single mutable WASM memory, so concurrent
// calculateWitness calls (e.g. via Promise.all) corrupt each other. Serialize
// every hash2 through one promise chain so calls never overlap.
let queue: Promise<unknown> = Promise.resolve();

export function hash2(a: Field, b: Field): Promise<string> {
  const run = async () => {
    const wc = await calculator();
    const w = await wc.calculateWitness({ a: BigInt(a), b: BigInt(b) }, false);
    return w[1].toString(); // witness[1] = output signal
  };
  const result = queue.then(run, run);
  queue = result.catch(() => {});
  return result;
}

// commitment = Hash2(Hash2(amount, pk), blinding); pk = Hash2(sk, 0)
export const pubkey = (sk: Field) => hash2(sk, 0);
export const nullifier = (sk: Field, leafIndex: Field) => hash2(sk, leafIndex);
export async function commitment(amount: Field, pk: Field, blinding: Field) {
  return hash2(await hash2(amount, pk), blinding);
}

// Depth-2 Merkle root over exactly 4 leaves.
export async function merkleRoot4(leaves: string[]): Promise<string> {
  if (leaves.length !== 4) throw new Error("merkleRoot4 expects 4 leaves");
  const h01 = await hash2(leaves[0], leaves[1]);
  const h23 = await hash2(leaves[2], leaves[3]);
  return hash2(h01, h23);
}

// Merkle proof for `index` in a 4-leaf tree.
// pathIndices[i] = 0 -> current node is the LEFT child at level i.
export async function merkleProof4(leaves: string[], index: number) {
  const h01 = await hash2(leaves[0], leaves[1]);
  const h23 = await hash2(leaves[2], leaves[3]);
  const table: Record<number, { pathElements: string[]; pathIndices: number[] }> = {
    0: { pathElements: [leaves[1], h23], pathIndices: [0, 0] },
    1: { pathElements: [leaves[0], h23], pathIndices: [1, 0] },
    2: { pathElements: [leaves[3], h01], pathIndices: [0, 1] },
    3: { pathElements: [leaves[2], h01], pathIndices: [1, 1] },
  };
  const r = table[index];
  if (!r) throw new Error("index out of range");
  return r;
}
