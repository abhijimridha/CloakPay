// snarkjs ships no TypeScript declarations. Loaded in the browser via a Web
// Worker from a CDN at runtime (see lib/proofWorker.ts) and imported
// directly in tests/parity.test.ts for the Node-side parity check — this
// ambient module keeps both usages type-checkable without a full API surface.
declare module "snarkjs";
