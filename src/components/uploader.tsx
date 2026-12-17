"use client";

import { ImageKitAbortError, upload } from "@imagekit/next";
import { Loader2, UploadCloud } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { getUploadAuth, type SaveResult, type UploadedFile } from "@/actions/media";
import { cn } from "@/lib/utils";

export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";
export const VIDEO_TYPES = "video/mp4,video/quicktime";
export const MB = 1024 * 1024;

type Props = {
  /** Comma-separated MIME types, e.g. IMAGE_TYPES. Checked before uploading. */
  accept: string;
  maxBytes: number;
  /** ImageKit folder, e.g. "/covers/<programId>". */
  folder: string;
  /** Upload as a private file (readable only through signed URLs). */
  private?: boolean;
  /** Form mode: put the uploaded path in a hidden input with this name. */
  name?: string;
  /** Action mode: save the upload on the server (a bound Server Action). */
  onSave?: (file: UploadedFile) => Promise<SaveResult>;
  /** Called once the file is uploaded (and saved). */
  onDone?: (file: UploadedFile) => void;
  label: string;
  hint?: string;
  className?: string;
};

/** Uploads one file from the browser straight to ImageKit, with a progress bar. */
export function Uploader({ accept, maxBytes, folder, private: isPrivate, name, onSave, onDone, label, hint, className }: Props) {
  const inputId = useId();
  const abortRef = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState("");

  // Leaving the page cancels an upload that is still running.
  useEffect(() => () => abortRef.current?.abort(), []);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // picking the same file again still fires onChange
    if (!file) return;
    setError(null);

    if (!accept.split(",").includes(file.type)) return setError(`That file type isn't supported. Use ${describe(accept)}.`);
    if (file.size > maxBytes) return setError(`That file is too big. The limit is ${Math.round(maxBytes / MB)} MB.`);

    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    try {
      const auth = await getUploadAuth();
      const res = await upload({
        ...auth,
        file,
        fileName: file.name,
        folder,
        isPrivateFile: !!isPrivate,
        useUniqueFileName: true,
        abortSignal: controller.signal,
        onProgress: (ev) => ev.lengthComputable && setProgress(Math.round((ev.loaded / ev.total) * 100)),
      });
      if (!res.filePath || !res.fileId) throw new Error("ImageKit didn't return the file path.");
      const uploaded: UploadedFile = { path: res.filePath, fileId: res.fileId, duration: res.duration };
      const saved = await onSave?.(uploaded);
      if (saved?.error) throw new Error(saved.error);
      setPath(uploaded.path);
      onDone?.(uploaded);
    } catch (err) {
      if (!(err instanceof ImageKitAbortError)) setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <div className={className}>
      <label
        htmlFor={inputId}
        className={cn(
          "eyebrow inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm border px-4 text-[11px] transition-colors hover:border-brand",
          busy && "pointer-events-none opacity-70",
        )}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
        {busy ? `Uploading ${progress}%` : label}
      </label>
      <input id={inputId} type="file" accept={accept} className="sr-only" onChange={onChange} disabled={busy} />
      {name && <input type="hidden" name={name} value={path} />}
      {busy && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-brand transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function describe(accept: string) {
  return accept
    .split(",")
    .map((t) => ({ "video/quicktime": "MOV" })[t] ?? t.split("/")[1].toUpperCase())
    .join(", ");
}
