// Generate circuit input vectors (positive + negative) into build/inputs/.
// Negatives violate exactly one constraint, so a correct circuit fails witness
// generation on them (the harness asserts the failure). Hashing is BLS12-381
// Poseidon255 via the compiled poseidon2 circuit (see hash255.mjs).
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { nullifier, merkleProof4, buildBatch } from "./crypto.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "build", "inputs");
mkdirSync(OUT, { recursive: true });

const TWO64 = (2n ** 64n).toString(); // first out-of-range 64-bit value
const w = (name, obj) =>
  writeFileSync(join(OUT, `${name}.json`),
    JSON.stringify(obj, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));

// --- commitment gadget (C3) ------------------------------------------------
w("commitment_test.ok", { amount: "100", pk: "42", blinding: "7" });

// --- range gadget (C3) -----------------------------------------------------
w("range_test.ok", { in: "1000000" });
w("range_test.bad_overflow", { in: TWO64 }); // expect witness failure

// --- payroll_batch (C4) ----------------------------------------------------
const notes = [
  { amount: 100, sk: 11, blinding: 1001 },
  { amount: 200, sk: 22, blinding: 1002 },
  { amount: 300, sk: 33, blinding: 1003 },
]; // 4th slot is the zero-note; fundedTotal = 600
const batch = await buildBatch(notes);
const batchInput = {
  fundedTotal: batch.fundedTotal,
  amount: batch.slots.map((s) => s.amount),
  pk: batch.slots.map((s) => s.pk),
  blinding: batch.slots.map((s) => s.blinding),
};
w("payroll_batch.ok", batchInput);
w("payroll_batch.bad_conservation", { ...batchInput, fundedTotal: "999" });
w("payroll_batch.bad_range", { ...batchInput, amount: [TWO64, "200", "300", "0"] });

// --- withdraw (C5) ---------------------------------------------------------
const idx = 0;
const note0 = batch.slots[idx];
const proof0 = await merkleProof4(batch.commitments, idx);
const recipient = "7777";
const nf0 = await nullifier(note0.sk, idx);
const withdrawOk = {
  amount: note0.amount,
  blinding: note0.blinding,
  sk: note0.sk,
  leafIndex: idx,
  pathElements: proof0.pathElements,
  pathIndices: proof0.pathIndices,
  root: batch.root,
  nullifier: nf0,
  recipient,
};
w("withdraw.ok", withdrawOk);
w("withdraw.bad_sk", { ...withdrawOk, sk: "99999" });          // wrong sk -> root mismatch
w("withdraw.bad_path", { ...withdrawOk, pathElements: ["123456789", proof0.pathElements[1]] });

// --- disclosure (C6) — MOAT ------------------------------------------------
const disclosureOk = {
  amount: batch.slots.map((s) => s.amount),
  pk: batch.slots.map((s) => s.pk),
  blinding: batch.slots.map((s) => s.blinding),
  commitments: batch.commitments,
  claimedTotal: batch.fundedTotal, // 600 (true)
};
w("disclosure.ok", disclosureOk);
w("disclosure.bad_total", { ...disclosureOk, claimedTotal: "601" }); // false total -> fails

console.log("fixtures written to", OUT);
