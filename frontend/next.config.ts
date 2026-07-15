import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

// Pin the Turbopack root to this frontend/ dir. Without it, Next walks up and
// can pick the monorepo root as the workspace root (it lives under code/, next
// to circuits/contracts), which corrupts the RSC client manifest.
const projectRoot = dirname(fileURLToPath(import.meta.url));

// snarkjs runs in the browser only — loaded in a Web Worker from a CDN (see
// lib/proofWorker.ts) — so it is never bundled. Circuit wasm/zkey artifacts live
// in public/circuits/ and are fetched at runtime. Keep snarkjs marked external so
// no server bundle ever pulls it in.
const nextConfig: NextConfig = {
  serverExternalPackages: ["snarkjs"],
  turbopack: { root: projectRoot },
};

export default nextConfig;
