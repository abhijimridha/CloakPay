"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProofProgress } from "@/components/proof-progress";
import { WalletGate } from "@/components/wallet-gate";
import { useWallet } from "@/store/wallet";
import { useProof } from "@/store/proof";
import { proveInWorker } from "@/lib/proof";
import { pubkey, commitment, merkleRoot4, merkleProof4, nullifier } from "@/lib/merkle";
import {
  invoke,
  bytesArg,
  addressArg,
  fetchHex,
  hasUsdcTrustline,
  addUsdcTrustline,
} from "@/lib/soroban";

// The claimable note (note 0 of the canonical batch).
const NOTE = { label: "Alice", amount: 100, sk: "11", blinding: "1001", index: 0 };
const BATCH = [
  { amount: 100, sk: "11", blinding: "1001" },
  { amount: 200, sk: "22", blinding: "1002" },
  { amount: 300, sk: "33", blinding: "1003" },
  { amount: 0, sk: "0", blinding: "0" },
];

export default function ClaimPage() {
  const { address } = useWallet();
  const { setStatus } = useProof();
  const [claimed, setClaimed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function claim() {
    if (!address) return toast.error("Connect Freighter first");
    try {
      setBusy(true);
      // 0) A Stellar account must trust USDC before it can receive it. Add the
      //    trustline once (Freighter signs a change_trust), then continue.
      if (!(await hasUsdcTrustline(address))) {
        toast("Adding USDC trustline (one-time)…");
        await addUsdcTrustline(address);
        toast.success("USDC trustline added");
      }

      setStatus("proving", "Proving note ownership + nullifier…");
      // Rebuild the batch tree client-side to derive the Merkle path + nullifier.
      const commitments = await Promise.all(
        BATCH.map(async (n) => commitment(n.amount, await pubkey(n.sk), n.blinding)),
      );
      const { pathElements, pathIndices } = await merkleProof4(commitments, NOTE.index);
      const root = await merkleRoot4(commitments);
      const nf = await nullifier(NOTE.sk, NOTE.index);
      const input = {
        amount: String(NOTE.amount),
        blinding: NOTE.blinding,
        sk: NOTE.sk,
        leafIndex: String(NOTE.index),
        pathElements,
        pathIndices: pathIndices.map(String),
        root,
        nullifier: nf,
        recipient: "7777",
      };
      await proveInWorker("withdraw", input);
      setStatus("done");
      toast.success("Withdraw proof generated in your browser");

      const proof = await fetchHex("withdraw", "proof");
      const pub = await fetchHex("withdraw", "public");
      const amt = await invoke(
        "withdraw",
        [bytesArg(proof), bytesArg(pub), addressArg(address)],
        address,
      );
      setClaimed(true);
      toast.success(`Claimed ${amt} USDC to your wallet`);
    } catch (e) {
      setStatus("error");
      toast.error(e instanceof Error ? e.message : "claim failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ProofProgress />
      <div>
        <h1 className="text-2xl font-semibold">Claim your pay</h1>
        <p className="text-muted-foreground">
          Prove you own a note in the batch (Merkle membership) and that its nullifier is unused —
          then the vault releases your USDC. No one learns which note you claimed.
        </p>
      </div>
      <WalletGate />

      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Claimable note</CardTitle>
          <CardDescription>Visible only to the holder of the note secret.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between">
            <span>{NOTE.label}</span>
            <span className="tabular-nums">{NOTE.amount} USDC</span>
          </div>
          <Button onClick={claim} disabled={busy || claimed} className="w-full">
            {claimed ? "Claimed ✓" : busy ? "Submitting…" : "Prove & claim"}
          </Button>
          {claimed && <Badge variant="secondary">paid to {address?.slice(0, 6)}…</Badge>}
        </CardContent>
      </Card>
    </div>
  );
}
