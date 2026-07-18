"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/store/wallet";
import { getBalances } from "@/lib/soroban";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const fmt = (v: string) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 });

export function WalletButton() {
  const { address, network, connecting, error, connect, disconnect, refresh } = useWallet();
  const [bal, setBal] = useState<{ xlm: string; usdc: string | null } | null>(null);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Poll balances while connected so they reflect claims/funding without reload.
  useEffect(() => {
    if (!address) return;
    let live = true;
    const load = () => getBalances(address).then((b) => live && setBal(b));
    load();
    const id = setInterval(load, 10_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [address]);

  const handleDisconnect = () => {
    disconnect();
    setBal(null);
  };

  if (address) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
          <span className="uppercase tracking-wide">{network ?? "testnet"}</span>
          <span className="rounded bg-muted px-1.5 py-0.5">
            {bal ? `${fmt(bal.xlm)} XLM` : "… XLM"}
          </span>
          <span className="rounded bg-muted px-1.5 py-0.5">
            {bal ? (bal.usdc !== null ? `${fmt(bal.usdc)} USDC` : "no USDC trustline") : "… USDC"}
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={handleDisconnect} title={address}>
          {short(address)} · disconnect
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-end">
      <Button size="sm" onClick={connect} disabled={connecting}>
        {connecting ? "Connecting…" : "Connect Freighter"}
      </Button>
      {error && <span className="mt-1 text-xs text-red-500">{error}</span>}
    </div>
  );
}
