"use server";

import * as Sentry from "@sentry/nextjs";
import { and, eq, min } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { lessons, profiles, programs, trainerProfiles } from "@/db/schema";
import { canWatchLesson, isDerivedFrom, isPathIn } from "@/lib/access";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getCurrentUser, requireRole, requireUser } from "@/lib/dal";
import { signUrl, uploadAuth } from "@/lib/imagekit";
import { fileUrl } from "@/lib/media";
import { ownsProgram } from "@/lib/member";

export type UploadedFile = { path: string; fileId: string; duration?: number };
export type SaveResult = { error?: string };

const isUuid = (id: unknown): id is string => z.uuid().safeParse(id).success;

/** What every "save this upload" action receives: a path inside `folder`, plus ImageKit's file id. */
const uploadIn = (folder: string) =>
  z.object({
    path: z.string().max(300).refine((p) => isPathIn(p, folder), "That file isn't in the expected folder."),
    fileId: z.string().min(1).max(100),
    duration: z.number().nonnegative().max(36_000).optional(),
  });

/** Signed parameters for one browser upload straight to ImageKit. */
export async function getUploadAuth() {
  await requireUser();
  return uploadAuth();
}

/** The signed-in coach's program, or null if it isn't theirs. */
async function ownProgram(trainerId: string, programId: string) {
  if (!isUuid(programId)) return null;
  const [row] = await db
    .select({ id: programs.id })
    .from(programs)
    .where(and(eq(programs.id, programId), eq(programs.trainerId, trainerId)))
    .limit(1);
  return row ?? null;
}

/** Profile photo for any signed-in user, uploaded to /avatars/<userId>. Coaches' public photo changes too. */
export async function saveMyPhoto(upload: UploadedFile): Promise<SaveResult> {
  const user = await requireUser();
  const parsed = uploadIn(`/avatars/${user.id}`).safeParse(upload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.transaction(async (tx) => {
    await tx.update(profiles).set({ avatarUrl: parsed.data.path }).where(eq(profiles.userId, user.id));
    await tx
      .update(trainerProfiles)
      .set({ photoUrl: parsed.data.path, photoFocus: null })
      .where(eq(trainerProfiles.userId, user.id));
  });
  if (user.profile.role === "trainer") invalidateCatalog(); // directory, profile and program pages show the photo
  else refresh(); // header avatar
  return {};
}

/** Program cover, uploaded to /covers/<programId>. */
export async function setProgramCover(programId: string, upload: UploadedFile): Promise<SaveResult> {
  const user = await requireRole("trainer");
  const program = await ownProgram(user.id, programId);
  if (!program) return { error: "Program not found." };
  const parsed = uploadIn(`/covers/${program.id}`).safeParse(upload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.update(programs).set({ coverUrl: parsed.data.path, coverFocus: null }).where(eq(programs.id, program.id));
  invalidateCatalog();
  return {};
}

/** Lesson video, uploaded as a private file to /lessons/<programId>. */
export async function setLessonVideo(lessonId: string, upload: UploadedFile): Promise<SaveResult> {
  const user = await requireRole("trainer");
  if (!isUuid(lessonId)) return { error: "Lesson not found." };
  const [lesson] = await db
    .select({ id: lessons.id, programId: lessons.programId })
    .from(lessons)
    .innerJoin(programs, eq(programs.id, lessons.programId))
    .where(and(eq(lessons.id, lessonId), eq(programs.trainerId, user.id)))
    .limit(1);
  if (!lesson) return { error: "Lesson not found." };
  const parsed = uploadIn(`/lessons/${lesson.programId}`).safeParse(upload);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { path, fileId, duration } = parsed.data;
  await db
    .update(lessons)
    .set({ videoPath: path, imagekitFileId: fileId, ...(duration ? { durationSec: Math.round(duration) } : {}) })
    .where(eq(lessons.id, lesson.id));
  Sentry.logger.info("Lesson video uploaded", { lessonId: lesson.id, programId: lesson.programId });
  invalidateCatalog(); // lesson length shows on public pages
  return {};
}

export type SignResult = { ok: true; url: string } | { ok: false; error: string };

/**
 * Sign one URL of a lesson's video for about an hour. The player calls this
 * for every resource it loads (HLS manifest, seek thumbnails, chapters,
 * subtitles). Who may watch is decided here from the lesson id alone; the URL
 * is only accepted if it is that lesson's own video or derived from it.
 */
export async function signLessonUrl(lessonId: string, url: string): Promise<SignResult> {
  const denied = { ok: false, error: "This lesson is locked." } as const;
  if (!isUuid(lessonId) || typeof url !== "string" || url.length > 2000) return denied;

  const [lesson] = await db
    .select({
      programId: lessons.programId,
      position: lessons.position,
      videoPath: lessons.videoPath,
      trainerId: programs.trainerId,
      published: programs.published,
    })
    .from(lessons)
    .innerJoin(programs, eq(programs.id, lessons.programId))
    .where(eq(lessons.id, lessonId))
    .limit(1);
  if (!lesson?.videoPath) return denied;

  const [[first], user] = await Promise.all([
    db.select({ position: min(lessons.position) }).from(lessons).where(eq(lessons.programId, lesson.programId)),
    getCurrentUser(),
  ]);
  const isOwner = user?.id === lesson.trainerId;
  const hasPurchase = user ? await ownsProgram(user.id, lesson.programId) : false;
  const isPreview = lesson.position === first?.position && lesson.published;
  if (!canWatchLesson({ isPreview, isOwner, hasPurchase })) return denied;
  if (!isDerivedFrom(url, fileUrl(lesson.videoPath))) return denied;

  return { ok: true, url: signUrl(url) };
}
