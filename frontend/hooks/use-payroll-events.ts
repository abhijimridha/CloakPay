"use client";

import { useEffect, useRef, useState } from "react";
import { readPayrollEvents, type PayrollEvent, server } from "@/lib/soroban";

type EventState = {
  events: PayrollEvent[];
  connected: boolean;
  error: string | null;
};

/** Reconnectable event stream with a ledger cursor. Consumers can use the
 * event list to refresh vault/balance queries without a page reload. */
export function usePayrollEvents(enabled = true): EventState {
  const cursor = useRef<number | null>(null);
  const [state, setState] = useState<EventState>({ events: [], connected: false, error: null });

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;

    const poll = async (): Promise<void> => {
      try {
        const latest = await server.getLatestLedger();
        const start = cursor.current ?? Math.max(1, latest.sequence - 1);
        const events = await readPayrollEvents(start);
        cursor.current = latest.sequence + 1;
        if (!active) return;
        setState((current) => {
          const seen = new Set(current.events.map((event) => event.id));
          return {
            events: [...current.events, ...events.filter((event) => !seen.has(event.id))].slice(
              -100,
            ),
            connected: true,
            error: null,
          };
        });
        delay = 1000;
      } catch (error) {
        if (!active) return;
        setState((current) => ({
          ...current,
          connected: false,
          error: error instanceof Error ? error.message : "Event stream unavailable",
        }));
        delay = Math.min(delay * 2, 30_000);
      }
      if (active) timer = setTimeout(() => void poll(), delay);
    };

    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [enabled]);

  return state;
}
