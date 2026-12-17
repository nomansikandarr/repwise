import { ChevronLeft, Eye, GripVertical, Pencil, Plus, Trash2, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setLessonVideo, setProgramCover } from "@/actions/media";
import { Panel, StatusPill } from "@/components/dashboard-shell";
import { Field, GhostButton, PrimaryButton, SelectInput, TextArea, TextInput } from "@/components/form";
import { MediaImage } from "@/components/media-image";
import { IMAGE_TYPES, MB, Uploader, VIDEO_TYPES } from "@/components/uploader";
import { getOwnProgram } from "@/lib/coach";
import { requireUser } from "@/lib/dal";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Edit program" };

const LEVELS = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const;

export default async function ProgramEditorPage({ params }: Props) {
  const { id } = await params;
  const user = await requireUser();
  const program = id === "new" ? null : await getOwnProgram(user.id, id); // null => blank "new program" form
  if (id !== "new" && !program) notFound();

  return (
    <>
      <Link href="/trainer/programs" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Programs
      </Link>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="display text-3xl">{program ? program.title : "New program"}</h1>
          <StatusPill status={program?.published ? "Published" : "Draft"} />
        </div>
        <div className="flex gap-2">
          {program && (
            <Link href={`/programs/${program.slug}`} className="eyebrow inline-flex h-11 items-center gap-2 rounded-sm border px-5 text-[11px] hover:border-foreground/40">
              <Eye className="size-4" /> Preview
            </Link>
          )}
          <PrimaryButton>{program ? "Save changes" : "Save draft"}</PrimaryButton>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.1fr]">
        <Panel title="Details" className="self-start">
          <div className="space-y-5 p-5">
            <Field label="Title">
              <TextInput defaultValue={program?.title} placeholder="e.g. Desi Strength 12" />
            </Field>
            <Field label="Short tagline">
              <TextInput defaultValue={program?.tagline} placeholder="One line that sells the result" />
            </Field>
            <Field label="Description">
              <TextArea defaultValue={program?.description} placeholder="Who is it for, what equipment is needed, what results to expect." />
            </Field>
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="Level">
                <SelectInput defaultValue={program ? LEVELS[program.level] : "Beginner"}>
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>Advanced</option>
                </SelectInput>
              </Field>
              <Field label="Length (weeks)">
                <TextInput type="number" defaultValue={program?.weeks} placeholder="8" />
              </Field>
              <Field label="Price (Rs)">
                <TextInput type="number" defaultValue={program?.price} placeholder="4500" />
              </Field>
            </div>
            <Field label="Cover image">
              {program ? (
                <>
                  {program.cover ? (
                    <div className="relative aspect-video overflow-hidden rounded-md border">
                      <MediaImage src={program.cover} alt="" fill sizes="600px" className="object-cover" style={{ objectPosition: program.focus ?? undefined }} />
                    </div>
                  ) : (
                    <div className="grid aspect-video place-items-center rounded-md border border-dashed text-sm text-muted-foreground">No cover yet</div>
                  )}
                  <Uploader
                    className="mt-3"
                    accept={IMAGE_TYPES}
                    maxBytes={5 * MB}
                    folder={`/covers/${program.id}`}
                    onSave={setProgramCover.bind(null, program.id)}
                    label={program.cover ? "Replace cover" : "Upload cover"}
                    hint="JPG, PNG or WebP, up to 5 MB, at least 1600 px wide."
                  />
                </>
              ) : (
                <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">You can add a cover once the program is created.</p>
              )}
            </Field>
          </div>
        </Panel>

        <Panel
          title={`Lessons (${program?.lessons.length ?? 0})`}
          action={<span className="text-xs text-muted-foreground">Drag to reorder</span>}
          className="self-start"
        >
          <ol className="divide-y">
            {(program?.lessons ?? []).map((l) => (
              <li key={l.id} className="p-3 sm:px-4">
                <div className="flex items-center gap-3">
                  <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground" />
                  <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-muted">
                    <Video className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {l.position}. {l.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {Math.max(1, Math.round((l.durationSec ?? 0) / 60))} min{l.position === 1 && " · Free preview"}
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
                  <button aria-label="Edit lesson" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
                    <Pencil className="size-3.5" />
                  </button>
                  <button aria-label="Delete lesson" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-destructive/15 hover:text-destructive">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
                {program && (
                  <Uploader
                    className="mt-2 pl-[4.75rem]"
                    accept={VIDEO_TYPES}
                    maxBytes={100 * MB}
                    folder={`/lessons/${program.id}`}
                    private
                    onSave={setLessonVideo.bind(null, l.id)}
                    label={l.videoPath ? "Replace video" : "Upload video"}
                  />
                )}
              </li>
            ))}
          </ol>
          <div className="space-y-4 border-t p-5">
            <p className="text-xs text-muted-foreground">
              MP4 or MOV, up to 100 MB per video. Videos are private: lesson 1 is a free preview, the rest play only for clients who
              bought the program.
            </p>
            <GhostButton className="w-full">
              <Plus className="size-4" /> Add lesson
            </GhostButton>
          </div>
        </Panel>
      </div>
    </>
  );
}
