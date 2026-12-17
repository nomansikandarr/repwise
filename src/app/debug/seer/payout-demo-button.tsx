"use client";

import { useState } from "react";
import * as Sentry from "@sentry/nextjs";
import { Button } from "@/components/ui/button";
import { calculateCoachPayout, demoSessions } from "@/lib/debug/payout-demo";

export function PayoutDemoButton() {
  const [result, setResult] = useState<{ ok: true; total: number } | { ok: false; message: string; eventId: string } | null>(null);

  function run() {
    try {
      setResult({ ok: true, total: calculateCoachPayout(demoSessions) });
    } catch (error) {
      const eventId = Sentry.captureException(error);
      setResult({ ok: false, message: error instanceof Error ? error.message : String(error), eventId });
    }
  }

  return (
    <div className="space-y-4">
      <Button onClick={run}>Calculate payout</Button>
      {result?.ok === true && (
        <p className="text-sm">Coach payout: PKR {result.total.toLocaleString("en-PK")}</p>
      )}
      {result?.ok === false && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <p className="font-medium text-destructive">The payout calculation crashed</p>
          <p className="mt-1 font-mono">{result.message}</p>
          <p className="mt-2 text-muted-foreground">Sent to Sentry as event {result.eventId}.</p>
        </div>
      )}
    </div>
  );
}
