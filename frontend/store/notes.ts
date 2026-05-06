"use client";
import { create } from "zustand";

// A payroll note: a hidden-amount disbursement to an employee/contractor.
export type Note = {
  label: string; // employee name (off-chain only)
  amount: number; // hidden on-chain
  sk: string; // employee secret (controls the claim)
  blinding: string; // per-note randomness / auditor view key
};

export type BatchResult = {
  commitments: string[];
  root: string;
  fundedTotal: number;
  proof: string; // soroban hex
  publicSignals: string; // soroban hex
};

type NotesState = {
  notes: Note[];
  batch: BatchResult | null;
  setNotes: (notes: Note[]) => void;
  addNote: (n: Note) => void;
  removeNote: (i: number) => void;
  setBatch: (b: BatchResult | null) => void;
  reset: () => void;
};

export const useNotes = create<NotesState>((set) => ({
  notes: [],
  batch: null,
  setNotes: (notes) => set({ notes }),
  addNote: (n) => set((s) => ({ notes: [...s.notes, n] })),
  removeNote: (i) => set((s) => ({ notes: s.notes.filter((_, j) => j !== i) })),
  setBatch: (batch) => set({ batch }),
  reset: () => set({ notes: [], batch: null }),
}));
