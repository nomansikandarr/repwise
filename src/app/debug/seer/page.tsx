import { demoSessions } from "@/lib/debug/payout-demo";
import { PayoutDemoButton } from "./payout-demo-button";

export const metadata = { title: "Seer demo" };

/** Sign-in required (enforced by the proxy). Click the button to send a real bug to Sentry. */
export default function SeerDemoPage() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-16">
      <h1 className="text-2xl font-semibold">Seer demo: coach payout</h1>
      <p className="mt-2 text-muted-foreground">
        Calculates a coach&apos;s take-home from three sessions. One session had no promo code, which the
        code doesn&apos;t handle.
      </p>
      <ul className="my-6 space-y-1 text-sm">
        {demoSessions.map((s) => (
          <li key={s.id}>
            {s.client}: PKR {s.price.toLocaleString("en-PK")}, {s.discount ? `${s.discount.code} (${s.discount.percent}% off)` : "no promo code"}
          </li>
        ))}
      </ul>
      <PayoutDemoButton />
    </main>
  );
}
