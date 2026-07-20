import {
  getAddress,
  isAllowed,
  isConnected,
  requestAccess,
  signTransaction,
} from "@stellar/freighter-api";

export const HORIZON_TESTNET_URL = "https://horizon-testnet.stellar.org";
export const STELLAR_TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export async function detectFreighter(): Promise<boolean> {
  const result = await isConnected();
  return result.isConnected;
}

export async function connectWallet(): Promise<string> {
  const allowed = await isAllowed();
  if (!allowed.isAllowed) {
    await requestAccess();
  }

  const wallet = await getAddress();
  if (!wallet.address) {
    throw new Error("Freighter did not return a wallet address.");
  }
  return wallet.address;
}

export async function getWalletAddress(): Promise<string | null> {
  const allowed = await isAllowed();
  if (!allowed.isAllowed) {
    return null;
  }

  const wallet = await getAddress();
  return wallet.address || null;
}

export async function signTx(xdr: string): Promise<string> {
  const result = await signTransaction(xdr, {
    networkPassphrase: STELLAR_TESTNET_PASSPHRASE,
  });
  if (!result.signedTxXdr) {
    throw new Error("Freighter did not return a signed transaction.");
  }
  return result.signedTxXdr;
}
