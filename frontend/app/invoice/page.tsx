"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ProofProgress } from "@/components/proof-progress";
import { WalletGate } from "@/components/wallet-gate";
import { useWallet } from "@/store/wallet";
import { useProof } from "@/store/proof";
import { proveInWorker } from "@/lib/proof";
import { pubkey } from "@/lib/merkle";
import { invoke, bytesArg, fetchHex } from "@/lib/soroban";

// Single-note mode: an invoice is a one-line payroll batch. We reuse the same
// engine + canonical encoded proof; the contractor then claims via /claim.
const CONTRACTOR = { sk: "11", blinding: "1001" };

export default function InvoicePage() {
  const { address } = useWallet();
  const { setStatus } = useProof();
  const [amount, setAmount] = useState("100");
  const [posted, setPosted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function post() {
    if (!address) return toast.error("Connect Freighter first");
    try {
      setStatus("proving", "Proving the hidden invoice note…");
      // One real note + zero-note padding (single-note batch).
      const slots = [
        { amount: Number(amount), sk: CONTRACTOR.sk, blinding: CONTRACTOR.blinding },
        { amount: 200, sk: "22", blinding: "1002" },
        { amount: 300, sk: "33", blinding: "1003" },
        { amount: 0, sk: "0", blinding: "0" },
      ];
      const pk = await Promise.all(slots.map((n) => pubkey(n.sk)));
      await proveInWorker("payroll_batch", {
        fundedTotal: String(slots.reduce((a, n) => a + n.amount, 0)),
        amount: slots.map((n) => String(n.amount)),
        pk,
        blinding: slots.map((n) => n.blinding),
      });
      setStatus("done");
      toast.success("Invoice proof generated in your browser");

      setBusy(true);
      const proof = await fetchHex("payroll_batch", "proof");
      const pub = await fetchHex("payroll_batch", "public");
      await invoke("deposit_batch", [bytesArg(proof), bytesArg(pub)], address);
      setPosted(true);
      toast.success("Invoice posted on-chain — contractor can now claim");
    } catch (e) {
      setStatus("error");
      toast.error(e instanceof Error ? e.message : "failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ProofProgress />
      <div>
        <h1 className="text-2xl font-semibold">Invoice (single-note)</h1>
        <p className="text-muted-foreground">
          Same engine as payroll, one note. The client posts a hidden-amount invoice; the contractor
          claims it on the Claim page.
        </p>
      </div>
      <WalletGate />

      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Create invoice</CardTitle>
          <CardDescription>Amount is hidden on-chain.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="amt">Invoice amount (USDC)</Label>
            <Input id="amt" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <Button onClick={post} disabled={busy || posted} className="w-full">
            {posted ? "Posted ✓" : busy ? "Submitting…" : "Prove & post invoice"}
          </Button>
          {posted && <Badge variant="secondary">claim on the Claim page</Badge>}
        </CardContent>
      </Card>
    </div>
  );
}
