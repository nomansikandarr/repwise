import "server-only";
import { createRealtime } from "@neon/realtime/server";
import { drizzleAdapter } from "@neon/realtime-drizzle";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { orders, profiles, programs } from "@/db/schema";

/**
 * Neon Realtime: live SQL queries pushed to the browser over a WebSocket.
 *
 * The server builds a query, seals it with NEON_REALTIME_SECRET (the browser
 * can't read or change a sealed query), and the browser subscribes. Each
 * committed transaction that changes the result is pushed as it happens.
 * Sealed queries expire after ~60s; /api/live/sales renews them.
 */

// Created on first use: `next build` imports this module without runtime secrets.
let realtime: ReturnType<typeof create> | undefined;
function create() {
  return createRealtime({
    secret: process.env.NEON_REALTIME_SECRET!,
    db: new URL(process.env.DATABASE_URL!).pathname.slice(1),
    adapter: drizzleAdapter(),
    debugMode: process.env.NODE_ENV === "development",
  });
}
const getRealtime = () => (realtime ??= create());

export const realtimeUrl = () => process.env.NEON_REALTIME_URL!;

/**
 * A coach's live sales feed: the 10 newest orders, each row also carrying
 * this month's paid totals (window aggregates run before LIMIT, so they cover
 * every order). Live queries can't call now(), so "this month" is anchored to
 * `monthStart`, which the page sends back on every renewal.
 *
 * The Drizzle adapter needs each selected key to equal its result column
 * name, so every camelCase key is aliased to itself. Sums and counts are cast
 * to int, because bigint arrives as a string on the live side.
 */
const salesQuery = (trainerId: string, monthStart: Date) =>
  db
    .select({
      id: orders.id,
      type: orders.type,
      status: orders.status,
      amount: orders.amount,
      trainerNet: sql<number>`${orders.trainerNet}`.as("trainerNet"),
      createdAt: sql<Date>`${orders.createdAt}`.mapWith(orders.createdAt).as("createdAt"),
      clientName: sql<string>`${profiles.displayName}`.as("clientName"),
      clientAvatar: sql<string | null>`${profiles.avatarUrl}`.as("clientAvatar"),
      programTitle: sql<string | null>`${programs.title}`.as("programTitle"),
      monthNet: sql<number>`(coalesce(sum(${orders.trainerNet}) filter (where ${orders.status} = 'paid' and ${orders.createdAt} >= ${monthStart.toISOString()}::timestamptz) over (), 0))::int`.as("monthNet"),
      monthSales: sql<number>`(count(*) filter (where ${orders.status} = 'paid' and ${orders.createdAt} >= ${monthStart.toISOString()}::timestamptz) over ())::int`.as("monthSales"),
    })
    .from(orders)
    .innerJoin(profiles, eq(profiles.userId, orders.clientId))
    .leftJoin(programs, eq(programs.id, orders.programId))
    .where(eq(orders.trainerId, trainerId))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(10);

export type SaleRow = Awaited<ReturnType<typeof salesQuery>>[number];

/** Read and seal the same query: the subscription's first result replaces these rows, so nothing falls in the gap. */
export async function loadSales(trainerId: string, monthStart: Date) {
  const query = salesQuery(trainerId, monthStart);
  const [rows, sealedQuery] = await Promise.all([query, getRealtime().seal({ query })]);
  return { rows, sealedQuery };
}

export const sealSales = (trainerId: string, monthStart: Date) =>
  getRealtime().seal({ query: salesQuery(trainerId, monthStart) });
