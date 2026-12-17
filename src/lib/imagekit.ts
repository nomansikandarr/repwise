import "server-only";
import { createHmac } from "node:crypto";
import { getUploadAuthParams } from "@imagekit/next/server";
import { IMAGEKIT_URL_ENDPOINT } from "@/lib/media";

/** Server-only ImageKit helpers. The private key never leaves this file. */

function keys() {
  const publicKey = process.env.IMAGEKIT_PUBLIC_KEY;
  const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!publicKey || !privateKey || !IMAGEKIT_URL_ENDPOINT) throw new Error("ImageKit is not configured");
  return { publicKey, privateKey };
}

/** Short-lived parameters that let the browser upload straight to ImageKit. */
export function uploadAuth() {
  const { publicKey, privateKey } = keys();
  return { ...getUploadAuthParams({ publicKey, privateKey }), publicKey };
}

export const SIGNED_URL_TTL_SECONDS = 3600;

/**
 * Sign an ImageKit URL so a private file can be read until it expires.
 * ImageKit's algorithm: HMAC-SHA1 (hex) of the URL after the endpoint plus the
 * expiry timestamp, sent as ik-t (expiry) and ik-s (signature). Any change to
 * the URL or its parameters breaks the signature.
 */
export function signUrl(rawUrl: string, expiresInSeconds = SIGNED_URL_TTL_SECONDS) {
  const { privateKey } = keys();
  const prefix = `${IMAGEKIT_URL_ENDPOINT}/`;
  if (!rawUrl.startsWith(prefix)) throw new Error("Not an ImageKit URL");
  const url = withoutSignature(rawUrl);
  const expiry = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const signature = createHmac("sha1", privateKey).update(url.slice(prefix.length) + expiry).digest("hex");
  return `${url}${url.includes("?") ? "&" : "?"}ik-t=${expiry}&ik-s=${signature}`;
}

/**
 * The player derives subtitle, chapter and seek-thumbnail URLs from the
 * already-signed video URL, so they arrive carrying its ik-t/ik-s. Drop those
 * (string-wise, so the rest of the query keeps its exact encoding) and re-sign.
 */
function withoutSignature(url: string) {
  const i = url.indexOf("?");
  if (i < 0) return url;
  const kept = url
    .slice(i + 1)
    .split("&")
    .filter((p) => p && !/^ik-[ts]=/.test(p));
  return kept.length ? `${url.slice(0, i)}?${kept.join("&")}` : url.slice(0, i);
}
