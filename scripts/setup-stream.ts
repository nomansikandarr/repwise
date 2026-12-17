/**
 * One-time Stream setup for Repwise. Safe to re-run.
 *
 *   pnpm stream:setup
 *
 * Creates the private call type for 1:1 coaching sessions, `repwise_session`:
 * only a call's members may read or join it. Ordinary users, guests and
 * anonymous visitors get no call permissions at all, so knowing a call id is
 * not enough to join. Calls are created by the server, with the coach and the
 * member as members (src/lib/stream.ts).
 *
 * It never changes an existing call type: if `repwise_session` already exists
 * it is left as it is.
 */
import { StreamClient } from "@stream-io/node-sdk";
import { config } from "dotenv";

config({ path: ".env.local" });

const CALL_TYPE = "repwise_session";

async function main() {
  const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
  const secret = process.env.STREAM_API_SECRET;
  if (!apiKey || !secret) throw new Error("Set NEXT_PUBLIC_STREAM_API_KEY and STREAM_API_SECRET in .env.local");
  const client = new StreamClient(apiKey, secret, { timeout: 15_000 });

  const existing = await client.video.listCallTypes();
  if (existing.call_types[CALL_TYPE]) {
    console.log(`Call type "${CALL_TYPE}" already exists; left unchanged.`);
  } else {
    await client.video.createCallType({
      name: CALL_TYPE,
      grants: {
        // No access for anyone who isn't a member of the call.
        user: [],
        guest: [],
        anonymous: [],
        // The coach and the member of a booking.
        call_member: ["read-call", "join-call", "send-audio", "send-video", "screenshare", "send-event"],
      },
    });
    console.log(`Created call type "${CALL_TYPE}".`);
  }

  const { grants } = await client.video.getCallType({ name: CALL_TYPE });
  for (const role of ["user", "guest", "anonymous", "call_member"]) {
    console.log(`  ${role.padEnd(12)} ${(grants[role] ?? []).join(", ") || "(none)"}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
