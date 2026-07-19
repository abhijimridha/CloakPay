// Cloakpay deployment config (Stellar testnet). Mirrors deployments/testnet.json.
export const NETWORK = "testnet";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const RPC_URL = "https://soroban-testnet.stellar.org";

// Filled in by scripts/deploy.sh; copy from deployments/testnet.json.
export const CONTRACTS = {
  admin: "GBFKTAI7DWEBJZZZ7TZUK4QNJTGN3JVD2TJWN77DUJXQ2EEPGYD7P46E",
  usdcSac: "CDX2EJYN3TCXY6XXBVRVZEV4IQ4WEY2OWTRPCMZ2LCL5ZJNOBN2CSVHW",
  payroll: "CDKUOXXIS7PH4CIEYS3325YCGUTSIIVBCB4FZM6TUVISJPAMIHETVYWL",
};

// Circuit proving artifacts served from public/circuits/.
export const CIRCUITS = {
  payroll_batch: {
    wasm: "/circuits/payroll_batch/payroll_batch.wasm",
    zkey: "/circuits/payroll_batch/payroll_batch_final.zkey",
  },
  withdraw: {
    wasm: "/circuits/withdraw/withdraw.wasm",
    zkey: "/circuits/withdraw/withdraw_final.zkey",
  },
  disclosure: {
    wasm: "/circuits/disclosure/disclosure.wasm",
    zkey: "/circuits/disclosure/disclosure_final.zkey",
  },
} as const;

export type CircuitName = keyof typeof CIRCUITS;
