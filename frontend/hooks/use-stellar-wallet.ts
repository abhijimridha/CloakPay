"use client";

import { useCallback, useEffect, useState } from "react";
import { connectWallet, detectFreighter, getWalletAddress, signTx } from "@/lib/stellar-wallet";
import { buildPaymentXdr, fetchXlmBalance, submitSignedTx } from "@/lib/stellar-sdk";

type WalletState = {
  address: string | null;
  balance: string | null;
  isConnected: boolean;
  isLoading: boolean;
  error: string | null;
};

type TransactionResult = { hash: string };

const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

export function useWallet(): WalletState & {
  connect: () => Promise<void>;
  disconnect: () => void;
  refreshBalance: () => Promise<void>;
  sendXlm: (to: string, amount: string) => Promise<TransactionResult>;
} {
  const [state, setState] = useState<WalletState>({
    address: null,
    balance: null,
    isConnected: false,
    isLoading: false,
    error: null,
  });

  const refreshBalance = useCallback(async (): Promise<void> => {
    if (!state.address) return;
    setState((current) => ({ ...current, isLoading: true, error: null }));
    try {
      const balance = await fetchXlmBalance(state.address);
      setState((current) => ({ ...current, balance, isLoading: false }));
    } catch (error) {
      setState((current) => ({
        ...current,
        isLoading: false,
        error: errorMessage(error, "Unable to fetch the XLM balance."),
      }));
    }
  }, [state.address]);

  const connect = useCallback(async (): Promise<void> => {
    setState((current) => ({ ...current, isLoading: true, error: null }));
    try {
      const detected = await detectFreighter();
      if (!detected) throw new Error("Freighter was not detected in this browser.");
      const address = await connectWallet();
      const balance = await fetchXlmBalance(address);
      setState({ address, balance, isConnected: true, isLoading: false, error: null });
    } catch (error) {
      setState((current) => ({
        ...current,
        isLoading: false,
        error: errorMessage(error, "Unable to connect Freighter."),
      }));
    }
  }, []);

  const sendXlm = useCallback(
    async (to: string, amount: string): Promise<TransactionResult> => {
      if (!state.address) throw new Error("Connect your wallet before sending XLM.");
      setState((current) => ({ ...current, isLoading: true, error: null }));
      try {
        const unsignedXdr = await buildPaymentXdr(state.address, to, amount);
        const signedXdr = await signTx(unsignedXdr);
        const result = await submitSignedTx(signedXdr);
        setState((current) => ({ ...current, isLoading: false }));
        await refreshBalance();
        return result;
      } catch (error) {
        const message = errorMessage(error, "Unable to send XLM.");
        setState((current) => ({ ...current, isLoading: false, error: message }));
        throw new Error(message);
      }
    },
    [refreshBalance, state.address],
  );

  useEffect(() => {
    let active = true;
    const restoreWallet = async (): Promise<void> => {
      try {
        if (!(await detectFreighter())) return;
        const address = await getWalletAddress();
        if (!active || !address) return;
        const balance = await fetchXlmBalance(address);
        if (active)
          setState({ address, balance, isConnected: true, isLoading: false, error: null });
      } catch (error) {
        if (active)
          setState((current) => ({
            ...current,
            error: errorMessage(error, "Unable to restore wallet connection."),
          }));
      }
    };
    void restoreWallet();
    return () => {
      active = false;
    };
  }, []);

  const disconnect = (): void =>
    setState({ address: null, balance: null, isConnected: false, isLoading: false, error: null });

  return { ...state, connect, disconnect, refreshBalance, sendXlm };
}
