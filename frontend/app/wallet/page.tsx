"use client";

import { StellarWalletPanel } from "@/components/wallet/stellar-wallet-panel";

export default function WalletPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Stellar Wallet — Freighter Integration</h1>
        <p className="mt-2 text-muted-foreground">
          Connect, view your testnet XLM balance, and send a payment.
        </p>
      </div>
      <StellarWalletPanel />
    </div>
  );
}
