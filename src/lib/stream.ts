import "server-only";
import * as Sentry from "@sentry/nextjs";
import { StreamClient } from "@stream-io/node-sdk";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";

/**
 * Server-side Stream access (@stream-io/node-sdk). The API secret lives only
 * here; browsers get short-lived user tokens from /api/stream/token.
 *
 * Every conversation and call is created on the server, after the app's own
 * checks, with exactly the two people involved as members. Browsers only open
 * or join what already exists.
 */

/** Private 1:1 session calls: only the call's members may join (see scripts/setup-stream.ts). */
export const CALL_TYPE = "repwise_session";

/** Token lifetime. Both SDKs renew through /api/stream/token before expiry. */
const TOKEN_TTL_SECONDS = 4 * 60 * 60;

let client: StreamClient | undefined;

/** Created on first use: `next build` imports this module without runtime secrets. */
export function getStream(): StreamClient {
  if (!client) {
    const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
    const secret = process.env.STREAM_API_SECRET;
    if (!apiKey || !secret) {
      throw new Error("Stream is not configured. Set NEXT_PUBLIC_STREAM_API_KEY and STREAM_API_SECRET in .env.local.");
    }
    client = new StreamClient(apiKey, secret, { timeout: 10_000 });
  }
  return client;
}

export type StreamUser = { id: string; name: string; image?: string };

/** Stream loads avatars from browsers, so relative paths become absolute app URLs. */
function absoluteImage(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  if (/^https?:\/\//.test(src)) return src;
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return new URL(src, base).toString();
}

/**
 * Only what the chat and the call need: an id, a display name and a picture.
 * No email, city or anything else personal is sent to Stream.
 */
export function toStreamUser(p: { userId: string; displayName: string; avatarUrl: string | null }): StreamUser {
  return { id: p.userId, name: p.displayName, image: absoluteImage(p.avatarUrl) };
}

/** Upsert users from our own profiles (never from request input). */
export async function upsertStreamUsers(userIds: string[]): Promise<void> {
  const rows = await db
    .select({ userId: profiles.userId, displayName: profiles.displayName, avatarUrl: profiles.avatarUrl })
    .from(profiles)
    .where(inArray(profiles.userId, userIds));
  if (rows.length !== new Set(userIds).size) throw new Error("Unknown user for Stream upsert");
  await getStream().upsertUsers(rows.map(toStreamUser));
}

export function createUserToken(userId: string): string {
  return getStream().generateUserToken({ user_id: userId, validity_in_seconds: TOKEN_TTL_SECONDS });
}

/**
 * The 1:1 conversation between two people: a "distinct" messaging channel,
 * keyed by its member list, so asking again returns the same channel.
 * Returns the channel id.
 */
export async function ensureDirectChannel(createdById: string, otherUserId: string): Promise<string> {
  // A named span, so slow Stream responses stand out in Sentry traces.
  return Sentry.startSpan({ name: "Stream: open 1:1 conversation", op: "stream.chat" }, async () => {
    await upsertStreamUsers([createdById, otherUserId]);
    const channel = getStream().chat.channel("messaging");
    await channel.getOrCreate({
      data: {
        created_by_id: createdById,
        members: [{ user_id: createdById }, { user_id: otherUserId }],
      },
    });
    if (!channel.id) throw new Error("Stream did not return a channel id");
    return channel.id;
  });
}

/**
 * The private call for one booking: id = booking id, both people as members
 * (role call_member), created by the coach. Safe to call repeatedly.
 */
export async function ensureBookingCall(booking: { id: string; trainerId: string; clientId: string }): Promise<string> {
  return Sentry.startSpan({ name: "Stream: open session call", op: "stream.video" }, async () => {
    await upsertStreamUsers([booking.trainerId, booking.clientId]);
    const call = getStream().video.call(CALL_TYPE, booking.id);
    await call.getOrCreate({
      data: {
        created_by_id: booking.trainerId,
        members: [{ user_id: booking.trainerId }, { user_id: booking.clientId }],
      },
    });
    return booking.id;
  });
}
