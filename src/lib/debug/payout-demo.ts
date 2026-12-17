/**
 * Demo for trying Sentry + Seer: a coach payout calculation with a deliberate bug.
 * Used only by /debug/seer. Not part of the real earnings code.
 */

export type DemoSession = {
  id: string;
  client: string;
  price: number; // PKR
  discount: { code: string; percent: number } | null; // null when no promo code was used
};

export const PLATFORM_FEE_PERCENT = 15;

export const demoSessions: DemoSession[] = [
  { id: "s1", client: "Ahmed Raza", price: 4500, discount: { code: "FIRST20", percent: 20 } },
  { id: "s2", client: "Bilal Khan", price: 4500, discount: { code: "RAMZAN10", percent: 10 } },
  { id: "s3", client: "Usman Tariq", price: 6000, discount: null },
];

/** What the coach takes home from one session after the promo discount and the platform fee. */
export function sessionPayout(session: DemoSession): number {
  const paid = session.price * (1 - session.discount!.percent / 100);
  return Math.round(paid * (1 - PLATFORM_FEE_PERCENT / 100));
}

export function calculateCoachPayout(sessions: DemoSession[]): number {
  return sessions.reduce((total, session) => total + sessionPayout(session), 0);
}
