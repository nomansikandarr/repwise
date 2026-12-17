"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { db } from "@/db";
import { orders, trainerProfiles } from "@/db/schema";
import { getCurrentUser } from "@/lib/dal";
import { ensureDirectChannel } from "@/lib/stream";

/**
 * Starting a conversation always happens here, on the server, after the
 * app's own checks. The browser can't name its own members.
 */

/** A member messages an approved coach (any signed-in member may, per the plan). */
export async function messageCoach(form: FormData): Promise<void> {
  const slug = z.string().min(1).max(80).parse(form.get("slug"));
  const user = await getCurrentUser();
  if (!user) redirect(`/auth/sign-in?redirectTo=${encodeURIComponent(`/trainers/${slug}`)}`);
  if (user.profile.role !== "client" || !user.profile.onboarded) redirect("/dashboard");

  const [coach] = await db
    .select({ userId: trainerProfiles.userId })
    .from(trainerProfiles)
    .where(and(eq(trainerProfiles.slug, slug), eq(trainerProfiles.status, "approved")))
    .limit(1);
  if (!coach || coach.userId === user.id) redirect("/trainers");

  const channelId = await ensureDirectChannel(user.id, coach.userId);
  Sentry.logger.info("Conversation opened", { startedBy: "member", coach: slug });
  redirect(`/app/messages?c=${encodeURIComponent(channelId)}`);
}

/** A coach messages one of their own clients (someone who has ordered from them). */
export async function messageClient(form: FormData): Promise<void> {
  const clientId = z.string().min(1).max(100).parse(form.get("clientId"));
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "trainer") redirect("/auth/sign-in");

  const [order] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.trainerId, user.id), eq(orders.clientId, clientId)))
    .limit(1);
  if (!order) redirect("/trainer/clients");

  const channelId = await ensureDirectChannel(user.id, clientId);
  Sentry.logger.info("Conversation opened", { startedBy: "coach" });
  redirect(`/trainer/messages?c=${encodeURIComponent(channelId)}`);
}
