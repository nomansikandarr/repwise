"use server";

import { eq } from "drizzle-orm";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { db } from "@/db";
import { bookings } from "@/db/schema";
import { canJoin } from "@/lib/booking/slots";
import { getCurrentUser } from "@/lib/dal";
import { CALL_TYPE, ensureBookingCall } from "@/lib/stream";

export type OpenCallResult = { ok: true; callType: string; callId: string } | { ok: false; message: string };

/**
 * Opens a booking's video call: runs when someone clicks "Set up camera & mic",
 * never during a page render. Only the booking's two people, only while the
 * room is open (10 minutes before the start until the end). The Stream call is
 * created with exactly those two as members.
 */
export async function openSessionCall(bookingId: string): Promise<OpenCallResult> {
  if (!z.uuid().safeParse(bookingId).success) return { ok: false, message: "This session doesn't exist." };
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Please sign in again." };

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking || (booking.clientId !== user.id && booking.trainerId !== user.id) || booking.status !== "confirmed") {
    return { ok: false, message: "This session isn't available." };
  }
  if (!canJoin(booking.startsAt, booking.endsAt, new Date())) {
    Sentry.logger.info("Session room opened outside its window", { bookingId: booking.id });
    return { ok: false, message: "The room is closed. It opens 10 minutes before the start and closes at the end." };
  }

  try {
    const callId = await ensureBookingCall(booking);
    if (booking.streamCallId !== callId) {
      await db.update(bookings).set({ streamCallId: callId }).where(eq(bookings.id, booking.id));
    }
    Sentry.logger.info("Session call opened", { bookingId: booking.id, role: booking.trainerId === user.id ? "coach" : "member" });
    return { ok: true, callType: CALL_TYPE, callId };
  } catch (error) {
    console.error("Could not prepare the Stream call", error);
    return { ok: false, message: "Video is unavailable right now. Please try again in a minute." };
  }
}
