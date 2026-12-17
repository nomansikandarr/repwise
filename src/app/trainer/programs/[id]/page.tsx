import { ChevronLeft, Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setProgramCover } from "@/actions/media";
import { Panel, StatusPill } from "@/components/dashboard-shell";
import { MediaImage } from "@/components/media-image";
import { LessonList, ProgramActions, ProgramDetailsForm } from "@/components/program-editor";
import { IMAGE_TYPES, MB, Uploader } from "@/components/uploader";
import { getOwnProgram } from "@/lib/coach";
import { requireUser } from "@/lib/dal";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Edit program" };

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
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="display min-w-0 text-3xl break-words">{program ? program.title : "New program"}</h1>
          <StatusPill status={program?.published ? "Published" : "Draft"} />
        </div>
        {program && (
          <div className="flex flex-wrap gap-2">
            {program.published && (
              <Link href={`/programs/${program.slug}`} className="eyebrow inline-flex h-11 items-center gap-2 rounded-sm border px-5 text-[11px] hover:border-foreground/40">
                <Eye className="size-4" /> View
              </Link>
            )}
            <ProgramActions programId={program.id} published={program.published} />
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.1fr]">
        <div className="self-start">
          <ProgramDetailsForm
            program={program}
            cover={
              <div>
                <span className="eyebrow mb-2 block text-[11px] text-muted-foreground">Cover image</span>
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
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">You can add a cover and lessons once the draft is created.</p>
                )}
              </div>
            }
          />
        </div>

        {program && (
          <Panel title={`Lessons (${program.lessons.length})`} action={<span className="text-xs text-muted-foreground">Use the arrows to reorder</span>} className="self-start">
            <LessonList programId={program.id} lessons={program.lessons} />
          </Panel>
        )}
      </div>
    </>
  );
}
