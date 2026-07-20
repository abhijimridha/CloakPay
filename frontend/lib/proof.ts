"use client";
import { CIRCUITS, type CircuitName } from "@/lib/config";

export type ProveResult = { proof: unknown; publicSignals: string[] };

// Generate a Groth16 proof in a Web Worker so the UI thread stays responsive.
export function proveInWorker(
  circuit: CircuitName,
  input: Record<string, unknown>,
): Promise<ProveResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./proofWorker.ts", import.meta.url));
    worker.onmessage = (e: MessageEvent) => {
      const data = e.data as {
        ok: boolean;
        proof?: unknown;
        publicSignals?: string[];
        error?: string;
      };
      worker.terminate();
      if (data.ok) resolve({ proof: data.proof, publicSignals: data.publicSignals! });
      else reject(new Error(data.error ?? "proving failed"));
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || "worker error"));
    };
    worker.postMessage({
      input,
      wasm: CIRCUITS[circuit].wasm,
      zkey: CIRCUITS[circuit].zkey,
    });
  });
}
