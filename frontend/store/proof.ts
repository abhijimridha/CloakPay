"use client";
import { create } from "zustand";

export type ProofStatus = "idle" | "proving" | "done" | "error";

type ProofState = {
  status: ProofStatus;
  message: string;
  setStatus: (status: ProofStatus, message?: string) => void;
  reset: () => void;
};

export const useProof = create<ProofState>((set) => ({
  status: "idle",
  message: "",
  setStatus: (status, message = "") => set({ status, message }),
  reset: () => set({ status: "idle", message: "" }),
}));
