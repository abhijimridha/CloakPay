"use client";
import {
  rpc,
  Horizon,
  TransactionBuilder,
  Contract,
  Asset,
  Operation,
  BASE_FEE,
  xdr,
  Address,
  nativeToScVal,
  scValToNative,
} from "@stellar/stellar-sdk";
import { signTransaction } from "@stellar/freighter-api";
import { CONTRACTS, NETWORK_PASSPHRASE, RPC_URL } from "@/lib/config";

export const server = new rpc.Server(RPC_URL);
export const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");

export type PayrollEvent = {
  id: string;
  ledger: number;
  topic: string;
  value: unknown;
};

/** Read contract events from a ledger cursor. RPC polling is used because
 * Soroban RPC does not provide a durable browser websocket subscription. */
export async function readPayrollEvents(startLedger: number): Promise<PayrollEvent[]> {
  const response = await server.getEvents({
    startLedger,
    filters: [{ type: "contract", contractIds: [CONTRACTS.payroll] }],
    limit: 100,
  });
  return response.events.map((event) => ({
    id: event.id,
    ledger: event.ledger,
    topic: event.topic.map((item) => item.toXDR("base64")).join("."),
    value: scValToNative(event.value),
  }));
}

// The demo USDC asset (issuer = the contract admin).
const USDC = () => new Asset("USDC", CONTRACTS.admin);

type SignFn = (
  xdr: string,
  opts: { networkPassphrase: string; address: string },
) => Promise<unknown>;

// Sign an XDR with Freighter, tolerating both the string and {signedTxXdr} shapes.
async function signXdr(unsignedXdr: string, caller: string): Promise<string> {
  const res = await (signTransaction as unknown as SignFn)(unsignedXdr, {
    networkPassphrase: NETWORK_PASSPHRASE,
    address: caller,
  });
  return typeof res === "string" ? res : (res as { signedTxXdr: string }).signedTxXdr;
}

// ---- ScVal helpers --------------------------------------------------------
export const bytesArg = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex.trim(), "hex"));
export const addressArg = (addr: string) => new Address(addr).toScVal();
export const i128Arg = (n: bigint | number) => nativeToScVal(BigInt(n), { type: "i128" });

// Fetch a static soroban-encoded hex artifact (vk/proof/public) from public/.
export async function fetchHex(circuit: string, kind: "vk" | "proof" | "public") {
  const res = await fetch(`/circuits/${circuit}/${kind}.hex`);
  if (!res.ok) throw new Error(`missing ${circuit}/${kind}.hex`);
  return (await res.text()).trim();
}

// Fetch the wallet's XLM and demo-USDC balances from Horizon.
// usdc is null when the account has no USDC trustline (can't hold it yet).
export async function getBalances(addr: string): Promise<{ xlm: string; usdc: string | null }> {
  try {
    const acc = await horizon.loadAccount(addr);
    const native = acc.balances.find((b) => b.asset_type === "native");
    const usdc = acc.balances.find(
      (b) => "asset_code" in b && b.asset_code === "USDC" && b.asset_issuer === CONTRACTS.admin,
    );
    return { xlm: native ? native.balance : "0", usdc: usdc ? usdc.balance : null };
  } catch {
    return { xlm: "0", usdc: null }; // account not found yet
  }
}

// Whether `addr` already trusts the demo USDC asset (required to RECEIVE it).
export async function hasUsdcTrustline(addr: string): Promise<boolean> {
  try {
    const acc = await horizon.loadAccount(addr);
    return acc.balances.some(
      (b) => "asset_code" in b && b.asset_code === "USDC" && b.asset_issuer === CONTRACTS.admin,
    );
  } catch {
    return false; // account not found -> certainly no trustline
  }
}

// Establish the USDC trustline (classic change_trust op, Freighter-signed, via
// Horizon). Required before a withdraw can pay USDC to this wallet.
export async function addUsdcTrustline(caller: string): Promise<void> {
  const account = await horizon.loadAccount(caller);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.changeTrust({ asset: USDC() }))
    .setTimeout(120)
    .build();
  const signedTx = TransactionBuilder.fromXDR(
    await signXdr(tx.toXDR(), caller),
    NETWORK_PASSPHRASE,
  );
  await horizon.submitTransaction(signedTx);
}

// Invoke a payroll contract method, signing with Freighter. Returns the native
// (JS) decoded return value.
export async function invoke(method: string, args: xdr.ScVal[], caller: string): Promise<unknown> {
  const source = await server.getAccount(caller);
  const contract = new Contract(CONTRACTS.payroll);
  const built = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(120)
    .build();

  const prepared = await server.prepareTransaction(built);
  const signedTx = TransactionBuilder.fromXDR(
    await signXdr(prepared.toXDR(), caller),
    NETWORK_PASSPHRASE,
  );
  const sent = await server.sendTransaction(signedTx);

  let status = await server.getTransaction(sent.hash);
  for (let i = 0; i < 30 && status.status === "NOT_FOUND"; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    status = await server.getTransaction(sent.hash);
  }
  if (status.status !== "SUCCESS") {
    throw new Error(`tx ${sent.hash} ended ${status.status}`);
  }
  return status.returnValue ? scValToNative(status.returnValue) : null;
}
