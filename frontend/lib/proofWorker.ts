/// <reference lib="webworker" />
// Web Worker: runs snarkjs Groth16 proving off the UI thread. snarkjs is loaded
// from a CDN via importScripts (never bundled). wasm/zkey are fetched by snarkjs
// from the URLs we pass (served from public/circuits/).
declare const snarkjs: {
  groth16: {
    fullProve: (
      input: unknown,
      wasm: string,
      zkey: string,
    ) => Promise<{ proof: unknown; publicSignals: string[] }>;
  };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(self as any).importScripts("https://cdn.jsdelivr.net/npm/snarkjs@0.7.6/build/snarkjs.min.js");

self.onmessage = async (e: MessageEvent) => {
  const { input, wasm, zkey } = e.data as { input: unknown; wasm: string; zkey: string };
  try {
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(input, wasm, zkey);
    self.postMessage({ ok: true, proof, publicSignals });
  } catch (err) {
    self.postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
