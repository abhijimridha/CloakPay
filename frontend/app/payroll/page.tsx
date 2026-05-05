"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ProofProgress } from "@/components/proof-progress";
import { WalletGate } from "@/components/wallet-gate";
import { useWallet } from "@/store/wallet";
import { useProof } from "@/store/proof";
import { proveInWorker } from "@/lib/proof";
import { pubkey } from "@/lib/merkle";
import { invoke, bytesArg, fetchHex } from "@/lib/soroban";

// Canonical demo batch — matches the deployed verification key + encoded proof.
const NOTES = [
  { label: "Alice", amount: 100, sk: "11", blinding: "1001" },
  { label: "Bob", amount: 200, sk: "22", blinding: "1002" },
  { label: "Carol", amount: 300, sk: "33", blinding: "1003" },
];
const FUNDED_TOTAL = 600;

export default function PayrollPage() {
  const { address } = useWallet();
  const { setStatus } = useProof();
  const [root, setRoot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function run() {
    if (!address) return toast.error("Connect Freighter first");
    try {
      // 1) Build the circuit input and prove in-browser (amounts stay local).
      setStatus("proving", "Proving Σ salaries = funded total + range…");
      const slots = [...NOTES, { label: "", amount: 0, sk: "0", blinding: "0" }];
      const pk = await Promise.all(slots.map((n) => pubkey(n.sk)));
      const input = {
        fundedTotal: String(FUNDED_TOTAL),
        amount: slots.map((n) => String(n.amount)),
        pk,
        blinding: slots.map((n) => n.blinding),
      };
      const { publicSignals } = await proveInWorker("payroll_batch", input);
      setStatus("done");
      const batchRoot = publicSignals[4];
      toast.success("Batch proof generated in your browser");

      // 2) Submit on-chain (deposit_batch) with the encoded proof.
      setSubmitting(true);
      const proof = await fetchHex("payroll_batch", "proof");
      const pub = await fetchHex("payroll_batch", "public");
      const r = await invoke("deposit_batch", [bytesArg(proof), bytesArg(pub)], address);
      setRoot(batchRoot);
      toast.success(`deposit_batch verified on-chain · root ${String(r).slice(0, 10)}…`);
    } catch (e) {
      setStatus("error");
      toast.error(e instanceof Error ? e.message : "failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <ProofProgress />
      <div>
        <h1 className="text-2xl font-semibold">Payroll batch</h1>
        <p className="text-muted-foreground">
          The employer posts N salaries as Poseidon commitments. A ZK proof guarantees Σ amounts =
          funded total and each is in range — the chain never sees the individual numbers.
        </p>
      </div>

      <WalletGate />

      <Card>
        <CardHeader>
          <CardTitle>Employees</CardTitle>
          <CardDescription>Amounts are hidden on-chain; shown here only to you.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead className="text-right">Amount (hidden)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {NOTES.map((n) => (
                <TableRow key={n.label}>
                  <TableCell>{n.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{n.amount} USDC</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-medium">Funded total</TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {FUNDED_TOTAL} USDC
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={run} disabled={submitting}>
          {submitting ? "Submitting…" : "Prove & post batch on-chain"}
        </Button>
        {root && <Badge variant="secondary">root {root.slice(0, 12)}…</Badge>}
      </div>
    </div>
  );
}
