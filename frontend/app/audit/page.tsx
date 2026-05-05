"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ProofProgress } from "@/components/proof-progress";
import { WalletGate } from "@/components/wallet-gate";
import { MerkleViz } from "@/components/merkle-viz";
import { useWallet } from "@/store/wallet";
import { useProof } from "@/store/proof";
import { proveInWorker } from "@/lib/proof";
import { pubkey, commitment, merkleRoot4 } from "@/lib/merkle";
import { invoke, bytesArg, fetchHex } from "@/lib/soroban";

// Auditor view keys (per-note blindings) shared by the employer.
const BATCH = [
  { amount: 100, sk: "11", blinding: "1001" },
  { amount: 200, sk: "22", blinding: "1002" },
  { amount: 300, sk: "33", blinding: "1003" },
  { amount: 0, sk: "0", blinding: "0" },
];
const TRUE_TOTAL = 600;

type Verdict = { ok: boolean; text: string } | null;

export default function AuditPage() {
  const { address } = useWallet();
  const { setStatus } = useProof();
  const [claimed, setClaimed] = useState(String(TRUE_TOTAL));
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [tree, setTree] = useState<{ leaves: string[]; root: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function audit() {
    try {
      setVerdict(null);
      setStatus("proving", "Proving Σ notes = claimed total…");
      const pk = await Promise.all(BATCH.map((n) => pubkey(n.sk)));
      const commitments = await Promise.all(
        BATCH.map(async (n, i) => commitment(n.amount, pk[i], n.blinding)),
      );
      setTree({ leaves: commitments, root: await merkleRoot4(commitments) });
      const input = {
        amount: BATCH.map((n) => String(n.amount)),
        pk,
        blinding: BATCH.map((n) => n.blinding),
        commitments,
        claimedTotal: claimed,
      };
      // A false total cannot satisfy the circuit — proving throws.
      await proveInWorker("disclosure", input);
      setStatus("done");

      // True total: anchor it on-chain via verify_disclosure.
      if (address && Number(claimed) === TRUE_TOTAL) {
        setBusy(true);
        const proof = await fetchHex("disclosure", "proof");
        const pub = await fetchHex("disclosure", "public");
        const total = await invoke("verify_disclosure", [bytesArg(proof), bytesArg(pub)], address);
        setVerdict({
          ok: true,
          text: `Total ${total} verified on-chain ✅ — individual amounts stay hidden.`,
        });
      } else {
        setVerdict({
          ok: true,
          text: `Total ${claimed} proven ✅ (connect wallet to anchor on-chain).`,
        });
      }
    } catch {
      setStatus("error");
      setVerdict({
        ok: false,
        text: `Claimed total ${claimed} is FALSE ❌ — the circuit rejected it.`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ProofProgress />
      <div>
        <h1 className="text-2xl font-semibold">Auditor disclosure</h1>
        <p className="text-muted-foreground">
          With the per-note view keys, prove the batch sums to a claimed total — without revealing
          any individual salary. This is the moat.
        </p>
      </div>

      <WalletGate />

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Prove a total</CardTitle>
          <CardDescription>
            Try the true total (600) or a false one to see the proof fail.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ct">Claimed total (USDC)</Label>
            <Input id="ct" value={claimed} onChange={(e) => setClaimed(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                setClaimed("600");
              }}
            >
              Use true total
            </Button>
            <Button variant="outline" onClick={() => setClaimed("601")}>
              Use false total
            </Button>
          </div>
          <Button onClick={audit} disabled={busy} className="w-full">
            {busy ? "Verifying on-chain…" : "Generate disclosure proof"}
          </Button>
          {verdict && (
            <Alert variant={verdict.ok ? "default" : "destructive"}>
              <AlertTitle>{verdict.ok ? "Verified" : "Rejected"}</AlertTitle>
              <AlertDescription>{verdict.text}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {tree && (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>Commitment tree</CardTitle>
          </CardHeader>
          <CardContent>
            <MerkleViz leaves={tree.leaves} root={tree.root} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
