import type { Transformation } from "@imagekit/next";

/**
 * Where every image and video lives. The database stores ImageKit file paths
 * ("/images/run.jpg", "/avatars/<user>/me.jpg"); sizes are picked per use by
 * changing the transformation in the URL, never by storing resized copies.
 * Safe to import from client and server code.
 */
export const IMAGEKIT_URL_ENDPOINT = (process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? "").replace(/\/$/, "");

/** The ImageKit ID is the first path segment of the default endpoint (https://ik.imagekit.io/<id>). */
export const IMAGEKIT_ID = IMAGEKIT_URL_ENDPOINT.split("/").pop() ?? "";

export const TRANSFORMS = {
  avatar: [{ width: 80, height: 80, focus: "face", radius: "max" }],
  trainerCard: [{ width: 400, height: 500 }],
  trainerHero: [{ width: 600, height: 750 }],
} satisfies Record<string, Transformation[]>;

/**
 * Absolute URLs (Google sign-up photos on lh3.googleusercontent.com) render
 * as-is, without transformations. Everything else is an ImageKit file path.
 */
export function isExternalImage(src: string) {
  return /^https?:\/\//.test(src);
}

/**
 * Small round avatar URL (w-80,h-80,fo-face,r-max) for places that need a
 * plain absolute URL rather than a component: the Stream chat user and the
 * account menu. Built here by hand because the SDK's URL builder is exported
 * from a client-only module that server code can't call.
 */
export function avatarUrl(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  if (isExternalImage(src)) return src;
  return `${IMAGEKIT_URL_ENDPOINT}${src}?tr=w-80,h-80,fo-face,r-max`;
}

/** Absolute ImageKit URL of a file path, without transformations. */
export function fileUrl(path: string) {
  return isExternalImage(path) ? path : `${IMAGEKIT_URL_ENDPOINT}${path}`;
}
