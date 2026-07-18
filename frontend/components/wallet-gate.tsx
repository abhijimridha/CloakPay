"use client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useWallet } from "@/store/wallet";

// Empty-state shown on action pages until a wallet is connected.
export function WalletGate() {
  const { address } = useWallet();
  if (address) return null;
  return (
    <Alert>
      <AlertTitle>Connect a wallet to continue</AlertTitle>
      <AlertDescription>
        Use the <strong>Connect Freighter</strong> button (top right) on Stellar testnet. Proofs
        generate in your browser; on-chain calls are signed by Freighter.
      </AlertDescription>
    </Alert>
  );
}
