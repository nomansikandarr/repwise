/** Pure access rules, shared by server actions and unit tests. */

/** Lesson 1 is a free preview; everything else needs the coach who owns it or a client who bought it. */
export function canWatchLesson({ isPreview, isOwner, hasPurchase }: { isPreview: boolean; isOwner: boolean; hasPurchase: boolean }) {
  return isPreview || isOwner || hasPurchase;
}

/**
 * True when an uploaded file path sits inside the expected folder, e.g.
 * isPathIn("/lessons/<programId>/v_ab12.mp4", "/lessons/<programId>").
 * Saved paths must pass this so nobody can point their content at another
 * coach's files (a free preview at someone else's private video, say).
 */
export function isPathIn(path: string, folder: string) {
  const prefix = `${folder.replace(/\/$/, "")}/`;
  return (
    path.startsWith(prefix) &&
    path.length > prefix.length &&
    !path.includes("..") &&
    !path.includes("//") &&
    !/[?#\\]/.test(path)
  );
}

/**
 * True when `url` is the lesson's own video or a resource the player derives
 * from it (HLS manifest, seek thumbnails, chapters, subtitles), e.g.
 * <endpoint>/lessons/p/v.mp4/ik-master.m3u8?tr=sr-240_360.
 */
export function isDerivedFrom(url: string, fileUrl: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const base = `${parsed.origin}${parsed.pathname}`;
  return (base === fileUrl || base.startsWith(`${fileUrl}/`)) && !parsed.pathname.includes("..");
}
