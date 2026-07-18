"use client";

import { FormEvent, useEffect, useState } from "react";
import { detectFreighter } from "@/lib/stellar-wallet";
import { useWallet } from "@/hooks/use-stellar-wallet";
import { Button } from "@/components/ui/button";

export function StellarWalletPanel() {
  const wallet = useWallet();
  const [freighterDetected, setFreighterDetected] = useState<boolean | null>(null);
  const [destination, setDestination] = useState("");
  const [amount, setAmount] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(
    null,
  );

  useEffect(() => {
    const check = async (): Promise<void> => {
      try {
        setFreighterDetected(await detectFreighter());
      } catch {
        setFreighterDetected(false);
      }
    };
    void check();
  }, []);

  const handleSend = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setFeedback(null);
    try {
      const result = await wallet.sendXlm(destination.trim(), amount);
      setFeedback({ kind: "success", message: `Transaction sent! Hash: ${result.hash}` });
      setDestination("");
      setAmount("");
    } catch (error) {
      setFeedback({
        kind: "error",
        message: error instanceof Error ? error.message : "Transaction failed.",
      });
    }
  };

  if (freighterDetected === false)
    return (
      <section className="rounded-2xl border p-6">
        <h2 className="text-xl font-semibold">Freighter required</h2>
        <p className="mt-2 text-muted-foreground">
          Install the Freighter browser extension to connect a Stellar testnet wallet.
        </p>
        <a
          className="mt-4 inline-block underline"
          href="https://freighter.app"
          target="_blank"
          rel="noreferrer"
        >
          Install Freighter
        </a>
      </section>
    );

  return (
    <section className="space-y-6 rounded-2xl border p-6">
      <div>
        <p className="text-sm font-medium text-muted-foreground">Stellar network</p>
        <p className="font-semibold">TESTNET</p>
      </div>
      {!wallet.isConnected ? (
        <div>
          <Button onClick={() => void wallet.connect()} disabled={wallet.isLoading}>
            {wallet.isLoading ? "Connecting…" : "Connect Wallet"}
          </Button>
        </div>
      ) : (
        <>
          <div className="rounded-xl bg-muted p-4">
            <p className="text-sm text-muted-foreground">Connected address</p>
            <p className="mt-1 break-all font-mono text-sm">{wallet.address}</p>
            <Button
              className="mt-3"
              variant="outline"
              onClick={wallet.disconnect}
              disabled={wallet.isLoading}
            >
              Disconnect
            </Button>
          </div>
          <div className="rounded-xl border p-5">
            <p className="text-sm text-muted-foreground">XLM balance</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">
              {wallet.balance === "0"
                ? "0 XLM (account not funded)"
                : `${wallet.balance ?? "—"} XLM`}
            </p>
            <Button
              className="mt-4"
              variant="outline"
              onClick={() => void wallet.refreshBalance()}
              disabled={wallet.isLoading}
            >
              {wallet.isLoading ? "Refreshing…" : "Refresh Balance"}
            </Button>
          </div>
          <form className="space-y-4" onSubmit={(event) => void handleSend(event)}>
            <h2 className="text-xl font-semibold">Send XLM</h2>
            <label className="block text-sm font-medium">
              Destination address
              <input
                required
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="G..."
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block text-sm font-medium">
              Amount (XLM)
              <input
                required
                min="0.0000001"
                step="any"
                type="number"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="1.0000000"
                className="mt-1 block w-full rounded-lg border bg-background px-3 py-2"
              />
            </label>
            <Button type="submit" disabled={wallet.isLoading}>
              {wallet.isLoading ? "Sending…" : "Send XLM"}
            </Button>
          </form>
        </>
      )}
      {feedback && (
        <p
          className={`rounded-lg p-3 text-sm ${feedback.kind === "success" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}
        >
          {feedback.kind === "success" ? (
            <>
              {feedback.message.split(" Hash: ")[0]} Hash:{" "}
              <a
                className="break-all underline"
                href={`https://stellar.expert/explorer/testnet/tx/${feedback.message.split(" Hash: ")[1]}`}
                target="_blank"
                rel="noreferrer"
              >
                {feedback.message.split(" Hash: ")[1]}
              </a>
            </>
          ) : (
            feedback.message
          )}
        </p>
      )}
      {wallet.error && !feedback && (
        <p className="rounded-lg bg-red-100 p-3 text-sm text-red-800">{wallet.error}</p>
      )}
    </section>
  );
}
