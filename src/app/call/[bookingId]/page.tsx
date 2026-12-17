import { eq } from "drizzle-orm";
import { CalendarClock, Loader2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { CallRoom } from "@/components/stream/call-room";
import { db } from "@/db";
import { bookings, profiles } from "@/db/schema";
import { canJoin } from "@/lib/booking/slots";
import { formatDay, formatTime } from "@/lib/format";
import { requireUser } from "@/lib/dal";

type Props = { params: Promise<{ bookingId: string }> };

export const metadata: Metadata = { title: "Live session" };

export default function CallPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="grid min-h-svh place-items-center bg-black"><Loader2 className="size-6 animate-spin text-white/60" /></div>}>
      <Call params={params} />
    </Suspense>
  );
}

/**
 * Only the booking's two participants may open the room, and only from 10
 * minutes before the start until the end. The Stream call itself is created by
 * a server action (actions/calls.ts) with exactly those two people as members;
 * the browser can only join it.
 */
async function Call({ params }: Props) {
  const { bookingId } = await params;
  const user = await requireUser();
  if (!z.uuid().safeParse(bookingId).success) notFound();

  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!booking || (booking.clientId !== user.id && booking.trainerId !== user.id) || booking.status === "cancelled") notFound();

  const isCoach = user.id === booking.trainerId;
  const exitHref = isCoach ? "/trainer/bookings" : "/app/bookings";
  const [other] = await db
    .select({ name: profiles.displayName })
    .from(profiles)
    .where(eq(profiles.userId, isCoach ? booking.clientId : booking.trainerId))
    .limit(1);
  const otherName = other?.name ?? (isCoach ? "your client" : "your coach");

  const now = new Date();
  if (booking.status === "completed" || now > booking.endsAt) {
    return <OutsideWindow title="This session has ended" body={`Your session with ${otherName} was ${formatDay(booking.startsAt, now)} at ${formatTime(booking.startsAt)}.`} exitHref={exitHref} />;
  }
  if (!canJoin(booking.startsAt, booking.endsAt, now)) {
    return (
      <OutsideWindow
        title="Not open yet"
        body={`Your session with ${otherName} is on ${formatDay(booking.startsAt, now)} at ${formatTime(booking.startsAt)}. The room opens 10 minutes before the start.`}
        exitHref={exitHref}
      />
    );
  }

  // The Stream call is created when the user clicks "Set up camera & mic"
  // (see actions/calls.ts), never during this render, which Next.js may prerender.
  return (
    <CallRoom
      bookingId={booking.id}
      title={`1:1 session with ${otherName} · ${formatTime(booking.startsAt)}`}
      otherName={otherName}
      exitHref={exitHref}
    />
  );
}

function OutsideWindow({ title, body, exitHref }: { title: string; body: string; exitHref: string }) {
  return (
    <div className="grid min-h-svh place-items-center bg-black px-4 text-white">
      <div className="max-w-md text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand text-brand-foreground">
          <CalendarClock className="size-7" />
        </span>
        <h1 className="display mt-6 text-3xl">{title}</h1>
        <p className="mt-3 text-white/70">{body}</p>
        <Link href={exitHref} className="eyebrow mt-8 inline-flex h-11 items-center rounded-sm border border-white/40 px-6 hover:border-white">
          Back to sessions
        </Link>
      </div>
    </div>
  );
}
