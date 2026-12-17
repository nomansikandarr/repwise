"use server";

import { and, count, eq, gt, gte, lte, max, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { enrollments, lessons, programs } from "@/db/schema";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { requireRole } from "@/lib/dal";
import type { ActionResult } from "./commerce";

/* Program and lesson editing for the signed-in coach. Every action checks
   that the program belongs to the caller. Lesson positions always stay 1..n:
   lesson URLs use the position, and lesson 1 is the free preview. */

const isUuid = (id: unknown): id is string => z.uuid().safeParse(id).success;

const LEVELS = ["beginner", "intermediate", "advanced"] as const;

const detailsSchema = z.object({
  title: z.string().trim().min(4, "At least 4 characters").max(80),
  tagline: z.string().trim().max(120),
  description: z.string().trim().min(40, "At least 40 characters").max(4000),
  level: z.enum(LEVELS, "Choose a level"),
  weeks: z.coerce.number().int("Whole weeks only").min(1, "At least 1 week").max(52, "Up to 52 weeks"),
  price: z.coerce.number().int("Whole rupees only").min(500, "Minimum price is Rs 500").max(100_000, "Maximum price is Rs 100,000"),
  tags: z.string().trim().max(200),
});

export type ProgramFormState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> } | undefined;

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 50) || "program";

/** The caller's program by id, or null. */
async function ownProgram(trainerId: string, programId: unknown) {
  if (!isUuid(programId)) return null;
  const [row] = await db
    .select({ id: programs.id, slug: programs.slug, published: programs.published })
    .from(programs)
    .where(and(eq(programs.id, programId), eq(programs.trainerId, trainerId)))
    .limit(1);
  return row ?? null;
}

/** The caller's lesson by id (through its program), or null. */
async function ownLesson(trainerId: string, lessonId: unknown) {
  if (!isUuid(lessonId)) return null;
  const [row] = await db
    .select({ id: lessons.id, programId: lessons.programId, position: lessons.position })
    .from(lessons)
    .innerJoin(programs, eq(programs.id, lessons.programId))
    .where(and(eq(lessons.id, lessonId), eq(programs.trainerId, trainerId)))
    .limit(1);
  return row ?? null;
}

/** Create a draft (no `programId` in the form) or save an existing program's details. */
export async function saveProgram(_prev: ProgramFormState, form: FormData): Promise<ProgramFormState> {
  const user = await requireRole("trainer");
  const parsed = detailsSchema.safeParse({
    title: form.get("title"),
    tagline: form.get("tagline") ?? "",
    description: form.get("description"),
    level: form.get("level"),
    weeks: form.get("weeks"),
    price: form.get("price"),
    tags: form.get("tags") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }
  const v = parsed.data;
  const tags = [...new Set(v.tags.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 5).map((t) => t.slice(0, 24));
  const details = { title: v.title, tagline: v.tagline, description: v.description, level: v.level, weeks: v.weeks, price: v.price, tags };

  const programId = form.get("programId");
  if (programId) {
    const program = await ownProgram(user.id, programId);
    if (!program) return { error: "Program not found." };
    // The slug stays as it was: buyers' links and lesson URLs use it.
    await db.update(programs).set(details).where(eq(programs.id, program.id));
    invalidateCatalog();
    return { ok: true };
  }

  // New draft with a unique, readable slug: title, then title-2, title-3...
  const base = slugify(v.title) === "new" ? "new-program" : slugify(v.title); // "new" is the editor's own URL
  const taken = new Set(
    (await db.select({ slug: programs.slug }).from(programs).where(sql`${programs.slug} like ${base + "%"}`)).map((r) => r.slug),
  );
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

  await db.insert(programs).values({ ...details, slug, trainerId: user.id, published: false });
  redirect(`/trainer/programs/${slug}`);
}

/** Publish or unpublish. Publishing needs a cover and at least one lesson. */
export async function setProgramPublished(programId: string, published: boolean): Promise<ActionResult> {
  const user = await requireRole("trainer");
  const program = await ownProgram(user.id, programId);
  if (!program) return { ok: false, error: "Program not found." };

  if (published) {
    const [[row], [lessonCount]] = await Promise.all([
      db.select({ cover: programs.coverUrl }).from(programs).where(eq(programs.id, program.id)),
      db.select({ n: count() }).from(lessons).where(eq(lessons.programId, program.id)),
    ]);
    if (!row.cover) return { ok: false, error: "Add a cover image before publishing." };
    if (!lessonCount.n) return { ok: false, error: "Add at least one lesson before publishing." };
  } else {
    // Buyers open their lessons through the public catalog, so a program
    // people have paid for can't be taken down.
    const [buyers] = await db.select({ n: count() }).from(enrollments).where(eq(enrollments.programId, program.id));
    if (buyers.n) return { ok: false, error: "Clients have bought this program, so it has to stay published." };
  }

  await db.update(programs).set({ published }).where(eq(programs.id, program.id));
  invalidateCatalog();
  return { ok: true };
}

/** Delete a program nobody has bought. */
export async function deleteProgram(programId: string): Promise<ActionResult> {
  const user = await requireRole("trainer");
  const program = await ownProgram(user.id, programId);
  if (!program) return { ok: false, error: "Program not found." };
  const [buyers] = await db.select({ n: count() }).from(enrollments).where(eq(enrollments.programId, program.id));
  if (buyers.n) return { ok: false, error: "Clients have bought this program, so it can't be deleted." };

  await db.delete(programs).where(eq(programs.id, program.id)); // lessons cascade
  invalidateCatalog();
  redirect("/trainer/programs");
}

/* -------------------------------- Lessons -------------------------------- */

const lessonTitle = z.string().trim().min(3, "Lesson titles need at least 3 characters.").max(100, "Keep lesson titles under 100 characters.");

/** Add a lesson at the end of the program. */
export async function addLesson(programId: string, title: string): Promise<ActionResult> {
  const user = await requireRole("trainer");
  const program = await ownProgram(user.id, programId);
  if (!program) return { ok: false, error: "Program not found." };
  const parsed = lessonTitle.safeParse(title);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const [{ last }] = await db.select({ last: max(lessons.position) }).from(lessons).where(eq(lessons.programId, program.id));
  if ((last ?? 0) >= 100) return { ok: false, error: "A program can have up to 100 lessons." };
  const position = (last ?? 0) + 1;
  await db.insert(lessons).values({ programId: program.id, position, title: parsed.data, isPreview: position === 1 });
  invalidateCatalog();
  return { ok: true };
}

export async function renameLesson(lessonId: string, title: string): Promise<ActionResult> {
  const user = await requireRole("trainer");
  const lesson = await ownLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };
  const parsed = lessonTitle.safeParse(title);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  await db.update(lessons).set({ title: parsed.data }).where(eq(lessons.id, lesson.id));
  invalidateCatalog();
  return { ok: true };
}

/**
 * Positions are unique per program and Postgres checks that row by row, so
 * renumbering goes through negative positions first.
 */
export async function deleteLesson(lessonId: string): Promise<ActionResult> {
  const user = await requireRole("trainer");
  const lesson = await ownLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };

  await db.transaction(async (tx) => {
    const after = and(eq(lessons.programId, lesson.programId), gt(lessons.position, lesson.position));
    await tx.delete(lessons).where(eq(lessons.id, lesson.id));
    await tx.update(lessons).set({ position: sql`-${lessons.position}` }).where(after);
    await tx
      .update(lessons)
      .set({ position: sql`-${lessons.position} - 1` })
      .where(and(eq(lessons.programId, lesson.programId), lte(lessons.position, -1)));
    await syncPreview(tx, lesson.programId);
  });
  invalidateCatalog();
  return { ok: true };
}

/** Swap a lesson with its neighbour above or below. */
export async function moveLesson(lessonId: string, direction: "up" | "down"): Promise<ActionResult> {
  const user = await requireRole("trainer");
  const lesson = await ownLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };
  const target = lesson.position + (direction === "up" ? -1 : 1);
  if (target < 1) return { ok: true };

  await db.transaction(async (tx) => {
    const [other] = await tx
      .select({ id: lessons.id })
      .from(lessons)
      .where(and(eq(lessons.programId, lesson.programId), eq(lessons.position, target)))
      .for("update");
    if (!other) return; // already last
    await tx.update(lessons).set({ position: -1 }).where(eq(lessons.id, lesson.id));
    await tx.update(lessons).set({ position: lesson.position }).where(eq(lessons.id, other.id));
    await tx.update(lessons).set({ position: target }).where(eq(lessons.id, lesson.id));
    await syncPreview(tx, lesson.programId);
  });
  invalidateCatalog();
  return { ok: true };
}

/** Lesson 1 is the free preview. */
async function syncPreview(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], programId: string) {
  await tx
    .update(lessons)
    .set({ isPreview: sql`${lessons.position} = 1` })
    .where(and(eq(lessons.programId, programId), gte(lessons.position, 1)));
}
