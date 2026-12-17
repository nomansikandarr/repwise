import { getCurrentUser } from "@/lib/dal";
import { createUserToken, getStream, toStreamUser } from "@/lib/stream";

const noStore = { "Cache-Control": "private, no-store" };

/**
 * Stream user token for the signed-in user, minted server-side with the API
 * secret. Extends the app's existing Neon Auth session: no session, no token.
 * Upserts only the requesting user. Both browser SDKs call this again to
 * renew before the token expires.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "UNAUTHENTICATED" }, { status: 401, headers: noStore });
  if (!user.profile.onboarded) return Response.json({ error: "ONBOARDING_REQUIRED" }, { status: 403, headers: noStore });

  const streamUser = toStreamUser(user.profile);
  await getStream().upsertUsers([streamUser]);

  return Response.json(
    { apiKey: process.env.NEXT_PUBLIC_STREAM_API_KEY, token: createUserToken(user.id), user: streamUser },
    { headers: noStore },
  );
}
