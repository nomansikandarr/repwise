"use client";

import { ArrowDown, ArrowUp, Check, Loader2, Pencil, Plus, Trash2, Video, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/actions/commerce";
import { setLessonVideo } from "@/actions/media";
import {
  addLesson,
  deleteLesson,
  deleteProgram,
  moveLesson,
  renameLesson,
  saveProgram,
  setProgramPublished,
} from "@/actions/programs";
import { Panel } from "@/components/dashboard-ui";
import { Field, GhostButton, PrimaryButton, SelectInput, TextArea, TextInput } from "@/components/form";
import { MB, Uploader, VIDEO_TYPES } from "@/components/uploader";
import { cn } from "@/lib/utils";

type Details = {
  id: string;
  title: string;
  tagline: string;
  description: string;
  level: "beginner" | "intermediate" | "advanced";
  weeks: number;
  price: number;
  tags: string[];
};

/** Runs an action and shows its error as a toast. Returns whether it worked. */
function useAction() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, success?: string) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        const res = await fn();
        if (!res) return resolve(true); // the action redirected
        if (res.ok) {
          if (success) toast.success(success);
        } else toast.error(res.error);
        resolve(res.ok);
      }),
    );
  return [pending, run] as const;
}

/** Details form. Without a program it creates a draft and opens it. */
export function ProgramDetailsForm({ program, cover }: { program: Details | null; cover?: React.ReactNode }) {
  const [state, action, pending] = useActionState(saveProgram, undefined);

  useEffect(() => {
    if (state?.ok) toast.success("Program saved");
    else if (state?.error) toast.error(state.error);
  }, [state]);

  const err = (f: string) =>
    state?.fieldErrors?.[f] && <span className="mt-1.5 block text-xs text-destructive">{state.fieldErrors[f]}</span>;

  return (
    // Submitted through onSubmit, not `action`: React resets a form after its
    // action runs, which would wipe what the coach typed when validation fails.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <Panel
        title="Details"
        action={
          <PrimaryButton type="submit" disabled={pending} className="h-9 px-4 text-[11px]">
            {pending && <Loader2 className="size-4 animate-spin" />}
            {program ? "Save changes" : "Create draft"}
          </PrimaryButton>
        }
      >
        <div className="space-y-5 p-5">
          {program && <input type="hidden" name="programId" value={program.id} />}
          <Field label="Title">
            <TextInput name="title" defaultValue={program?.title} placeholder="e.g. Desi Strength 12" required maxLength={80} />
            {err("title")}
          </Field>
          <Field label="Short tagline">
            <TextInput name="tagline" defaultValue={program?.tagline} placeholder="One line that sells the result" maxLength={120} />
            {err("tagline")}
          </Field>
          <Field label="Description">
            <TextArea
              name="description"
              defaultValue={program?.description}
              placeholder="Who is it for, what equipment is needed, what results to expect."
              required
              maxLength={4000}
            />
            {err("description")}
          </Field>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Level">
              <SelectInput name="level" defaultValue={program?.level ?? "beginner"}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </SelectInput>
              {err("level")}
            </Field>
            <Field label="Length (weeks)">
              <TextInput name="weeks" type="number" min={1} max={52} defaultValue={program?.weeks} placeholder="8" required />
              {err("weeks")}
            </Field>
            <Field label="Price (Rs)">
              <TextInput name="price" type="number" min={500} max={100000} step={100} defaultValue={program?.price} placeholder="4500" required />
              {err("price")}
            </Field>
          </div>
          <Field label="Tags" hint="Up to 5, separated by commas. Example: Home workout, Fat loss">
            <TextInput name="tags" defaultValue={program?.tags.join(", ")} maxLength={200} />
            {err("tags")}
          </Field>
          {cover}
        </div>
      </Panel>
    </form>
  );
}

/** Publish/unpublish and delete, shown in the editor header. */
export function ProgramActions({ programId, published }: { programId: string; published: boolean }) {
  const [pending, run] = useAction();
  return (
    <>
      <GhostButton
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm("Delete this program and all its lessons? This can't be undone.")) run(() => deleteProgram(programId));
        }}
        className="hover:border-destructive hover:text-destructive"
      >
        <Trash2 className="size-4" /> Delete
      </GhostButton>
      <PrimaryButton
        type="button"
        disabled={pending}
        onClick={() => run(() => setProgramPublished(programId, !published), published ? "Program unpublished" : "Program published")}
      >
        {pending && <Loader2 className="size-4 animate-spin" />}
        {published ? "Unpublish" : "Publish"}
      </PrimaryButton>
    </>
  );
}

type LessonRow = { id: string; position: number; title: string; durationSec: number | null; videoPath: string | null };

export function LessonList({ programId, lessons }: { programId: string; lessons: LessonRow[] }) {
  const [pending, run] = useAction();
  const [newTitle, setNewTitle] = useState("");

  return (
    <>
      <ol className={cn("divide-y", pending && "opacity-70")}>
        {lessons.map((l, i) => (
          <LessonItem key={l.id} lesson={l} programId={programId} first={i === 0} last={i === lessons.length - 1} />
        ))}
        {!lessons.length && <li className="p-5 text-sm text-muted-foreground">No lessons yet. Add the first one below.</li>}
      </ol>
      <div className="space-y-4 border-t p-5">
        <p className="text-xs text-muted-foreground">
          MP4 or MOV, up to 100 MB per video. Videos are private: lesson 1 is a free preview, the rest play only for clients who
          bought the program.
        </p>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={async (e) => {
            e.preventDefault();
            const submitted = newTitle;
            // Clear only if the coach hasn't started typing the next title meanwhile.
            if (await run(() => addLesson(programId, submitted), "Lesson added")) setNewTitle((t) => (t === submitted ? "" : t));
          }}
        >
          <TextInput
            aria-label="New lesson title"
            placeholder="New lesson title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={100}
            required
          />
          <GhostButton type="submit" disabled={pending} className="shrink-0">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Add lesson
          </GhostButton>
        </form>
      </div>
    </>
  );
}

function LessonItem({ lesson: l, programId, first, last }: { lesson: LessonRow; programId: string; first: boolean; last: boolean }) {
  const [pending, run] = useAction();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(l.title);
  const iconButton = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

  return (
    <li className={cn("p-3 sm:px-4", pending && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex flex-col">
          <button type="button" aria-label="Move lesson up" disabled={first || pending} onClick={() => run(() => moveLesson(l.id, "up"))} className={cn(iconButton, "h-5")}>
            <ArrowUp className="size-3.5" />
          </button>
          <button type="button" aria-label="Move lesson down" disabled={last || pending} onClick={() => run(() => moveLesson(l.id, "down"))} className={cn(iconButton, "h-5")}>
            <ArrowDown className="size-3.5" />
          </button>
        </div>
        <span className="hidden size-10 shrink-0 place-items-center rounded-sm bg-muted min-[400px]:grid">
          <Video className="size-4" />
        </span>
        {editing ? (
          <form
            className="flex min-w-0 flex-1 items-center gap-1"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => renameLesson(l.id, title), "Lesson renamed")) setEditing(false);
            }}
          >
            <TextInput aria-label="Lesson title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required autoFocus className="h-9" />
            <button type="submit" aria-label="Save title" disabled={pending} className={iconButton}>
              <Check className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Cancel"
              onClick={() => {
                setTitle(l.title);
                setEditing(false);
              }}
              className={iconButton}
            >
              <X className="size-4" />
            </button>
          </form>
        ) : (
          <>
            <div className="min-w-40 flex-1">
              <p className="truncate text-sm font-medium">
                {l.position}. {l.title}
              </p>
              <p className="text-xs text-muted-foreground">
                {l.durationSec ? `${Math.max(1, Math.round(l.durationSec / 60))} min` : "No video yet"}
                {l.position === 1 && " · Free preview"}
              </p>
            </div>
            <span
              className={cn(
                "eyebrow rounded-sm px-2 py-1 text-[10px]",
                l.videoPath ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {l.videoPath ? "Ready" : "No video"}
            </span>
            <button type="button" aria-label="Edit lesson title" onClick={() => setEditing(true)} className={iconButton}>
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label="Delete lesson"
              disabled={pending}
              onClick={() => {
                if (confirm(`Delete "${l.title}"? Its video and clients' progress on it go too.`)) run(() => deleteLesson(l.id), "Lesson deleted");
              }}
              className={cn(iconButton, "hover:bg-destructive/15 hover:text-destructive")}
            >
              <Trash2 className="size-3.5" />
            </button>
          </>
        )}
      </div>
      <Uploader
        className="mt-2 sm:pl-[4.75rem]"
        accept={VIDEO_TYPES}
        maxBytes={100 * MB}
        folder={`/lessons/${programId}`}
        private
        onSave={(file) => setLessonVideo(l.id, file)}
        label={l.videoPath ? "Replace video" : "Upload video"}
      />
    </li>
  );
}
