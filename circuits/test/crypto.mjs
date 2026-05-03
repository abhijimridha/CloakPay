// Shared ZK crypto helpers over BLS12-381 (Poseidon255 via hash255.mjs).
// Mirrors the Circom gadgets exactly so fixtures match in-circuit computation.
// All functions are async (the underlying hash runs a wasm witness calc).
import { hash2 } from "./hash255.mjs";

// C = Hash2(Hash2(amount, pk), blinding)
export async function commitment(amount, pk, blinding) {
  return hash2(await hash2(amount, pk), blinding);
}

// pk = Hash2(sk, 0)
export async function pubkey(sk) {
  return hash2(sk, 0);
}

// nullifier = Hash2(sk, leafIndex)
export async function nullifier(sk, leafIndex) {
  return hash2(sk, leafIndex);
}

// Depth-2 Merkle root over exactly 4 leaves (arity-2 Poseidon255).
export async function merkleRoot4(leaves) {
  if (leaves.length !== 4) throw new Error("merkleRoot4 expects 4 leaves");
  const h01 = await hash2(leaves[0], leaves[1]);
  const h23 = await hash2(leaves[2], leaves[3]);
  return hash2(h01, h23);
}

// Merkle proof (pathElements, pathIndices) for `index` in a 4-leaf tree.
// pathIndices[i] = 0 -> current node is the LEFT child at level i.
export async function merkleProof4(leaves, index) {
  const h01 = await hash2(leaves[0], leaves[1]);
  const h23 = await hash2(leaves[2], leaves[3]);
  let pathElements, pathIndices;
  if (index === 0) { pathElements = [leaves[1], h23]; pathIndices = [0, 0]; }
  else if (index === 1) { pathElements = [leaves[0], h23]; pathIndices = [1, 0]; }
  else if (index === 2) { pathElements = [leaves[3], h01]; pathIndices = [0, 1]; }
  else if (index === 3) { pathElements = [leaves[2], h01]; pathIndices = [1, 1]; }
  else throw new Error("index out of range");
  return { pathElements, pathIndices };
}

// Build a capacity-4 payroll batch. note = { amount, sk, blinding }.
// Unused slots become the zero-note (amount=sk=blinding=0).
export async function buildBatch(notes) {
  const slots = [];
  for (let i = 0; i < 4; i++) {
    const n = notes[i] || { amount: 0, sk: 0, blinding: 0 };
    const pk = await pubkey(n.sk);
    slots.push({
      amount: BigInt(n.amount),
      sk: BigInt(n.sk),
      pk,
      blinding: BigInt(n.blinding),
      commitment: await commitment(n.amount, pk, n.blinding),
    });
  }
  const commitments = slots.map((s) => s.commitment);
  const root = await merkleRoot4(commitments);
  const fundedTotal = slots.reduce((a, s) => a + s.amount, 0n);
  return { slots, commitments, root, fundedTotal };
}
