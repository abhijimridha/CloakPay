"use client";

import { usePayrollEvents } from "@/hooks/use-payroll-events";

export function PayrollEventStatus() {
  const { connected, events } = usePayrollEvents();
  const last = events.at(-1);
  return (
    <div
      className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
      role="status"
    >
      <span className={connected ? "text-emerald-600" : "text-amber-600"}>●</span>{" "}
      {connected ? "Live contract events" : "Reconnecting to contract events"}
      {last ? ` · latest ledger ${last.ledger}` : " · waiting for events"}
    </div>
  );
}
