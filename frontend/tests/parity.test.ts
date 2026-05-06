// Proof parity: the browser proving path (snarkjs groth16.fullProve on the same
// wasm/zkey shipped to the browser) must produce the SAME public signals as the
// offline CLI run that generated the committed fixture — and the proof must
// verify. Catches wasm/witness mismatches that silently break demos.
import { describe, it, expect } from "vitest";
import * as snarkjs from "snarkjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const art = (c: string, f: string) => join(ROOT, "circuits", "artifacts", c, f);
const pub = (c: string, f: string) => join(ROOT, "frontend", "public", "circuits", c, f);
const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8"));

describe.each(["disclosure", "payroll_batch", "withdraw"])(
  "browser/CLI proof parity: %s",
  (circuit) => {
    it("produces identical public signals and verifies", async () => {
      const input = readJson(art(circuit, "input.json"));
      const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        input,
        pub(circuit, `${circuit}.wasm`),
        pub(circuit, `${circuit}_final.zkey`),
      );

      const expected = readJson(art(circuit, "public.json")).map(String);
      expect(publicSignals).toEqual(expected);

      const vkey = readJson(art(circuit, "verification_key.json"));
      expect(await snarkjs.groth16.verify(vkey, publicSignals, proof)).toBe(true);
    }, 120_000);
  },
);
