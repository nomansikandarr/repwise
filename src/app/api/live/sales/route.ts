import { getCurrentUser, getMyTrainerProfile } from "@/lib/dal";
import { sealSales } from "@/lib/realtime";

const noStore = { "Cache-Control": "private, no-store" };
const DAY = 86_400_000;

/**
 * Renews the coach dashboard's sealed sales query (they expire after ~60s).
 * A Route Handler, not a Server Action, because actions run one at a time and
 * a renewal would queue behind pending writes.
 *
 * The page sends the user it was loaded for and its month start. Anyone else
 * counts as signed out (401), so a page left open after a sign-out or account
 * switch reloads instead of streaming the wrong coach's sales.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { userId?: unknown; monthStart?: unknown };
  const user = await getCurrentUser();
  if (!user || user.id !== body.userId || user.profile.role !== "trainer") {
    return Response.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: noStore });
  }
  const coach = await getMyTrainerProfile(user.id);
  if (coach?.status !== "approved") {
    return Response.json({ error: "FORBIDDEN" }, { status: 403, headers: noStore });
  }

  // Must reseal the exact same query, so the month start comes from the page;
  // only accept a sane recent instant.
  const monthStart = new Date(typeof body.monthStart === "string" ? body.monthStart : NaN);
  const age = Date.now() - monthStart.getTime();
  if (Number.isNaN(age) || age < 0 || age > 62 * DAY) {
    return Response.json({ error: "BAD_REQUEST" }, { status: 400, headers: noStore });
  }

  return Response.json(await sealSales(user.id, monthStart), { headers: noStore });
}
