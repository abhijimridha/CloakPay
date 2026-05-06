"use client";
import { create } from "zustand";
import { isConnected, requestAccess, getAddress, getNetwork } from "@stellar/freighter-api";

type WalletState = {
  address: string | null;
  network: string | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
};

// Loosely typed: freighter-api return shapes vary across versions.
const pick = (v: unknown, key: string): string | null =>
  v && typeof v === "object" && key in (v as Record<string, unknown>)
    ? ((v as Record<string, unknown>)[key] as string)
    : null;

export const useWallet = create<WalletState>((set) => ({
  address: null,
  network: null,
  connecting: false,
  error: null,

  connect: async () => {
    set({ connecting: true, error: null });
    try {
      const access = await requestAccess();
      const addr = pick(access, "address") ?? pick(await getAddress(), "address");
      const net = pick(await getNetwork(), "network");
      if (!addr) throw new Error("Freighter did not return an address");
      set({ address: addr, network: net });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Failed to connect Freighter" });
    } finally {
      set({ connecting: false });
    }
  },

  disconnect: () => set({ address: null, network: null, error: null }),

  refresh: async () => {
    try {
      const conn = (await isConnected()) as { isConnected?: boolean };
      if (!conn?.isConnected) return;
      const addr = pick(await getAddress(), "address");
      const net = pick(await getNetwork(), "network");
      if (addr) set({ address: addr, network: net });
    } catch {
      /* not connected */
    }
  },
}));
