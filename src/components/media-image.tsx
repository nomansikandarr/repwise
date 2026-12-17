import { Image as IKImage, type Transformation } from "@imagekit/next";
import NextImage, { type ImageProps } from "next/image";
import { IMAGEKIT_URL_ENDPOINT, isExternalImage } from "@/lib/media";

type Props = Omit<ImageProps, "src" | "loader"> & { src: string; transformation?: Transformation[] };

/**
 * Every image in the app renders through here. ImageKit file paths get
 * ImageKit's automatic format (WebP/AVIF), compression and a responsive srcset,
 * plus an optional transformation (crop, face focus...). Absolute URLs, such as
 * Google sign-up photos, render as-is with no transformation.
 */
export function MediaImage({ src, transformation, ...props }: Props) {
  if (isExternalImage(src)) return <NextImage src={src} unoptimized referrerPolicy="no-referrer" {...props} />;
  return <IKImage urlEndpoint={IMAGEKIT_URL_ENDPOINT} src={src} transformation={transformation} {...props} />;
}
