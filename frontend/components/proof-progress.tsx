"use client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { useProof } from "@/store/proof";

// Shows ZK proof-generation progress. Open while status === "proving".
export function ProofProgress() {
  const { status, message } = useProof();
  const open = status === "proving";
  const value = status === "proving" ? 66 : status === "done" ? 100 : 0;
  return (
    <Dialog open={open}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Generating zero-knowledge proof…</DialogTitle>
          <DialogDescription>
            {message || "Proving in your browser — amounts never leave this device."}
          </DialogDescription>
        </DialogHeader>
        <Progress value={value} />
      </DialogContent>
    </Dialog>
  );
}
