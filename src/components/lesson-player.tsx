"use client";

import type { IKPlayerOptions, SourceOptions } from "@imagekit/video-player/react";
import "@imagekit/video-player/styles.css";
import { VideoOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { signLessonUrl } from "@/actions/media";
import { IMAGEKIT_ID, fileUrl } from "@/lib/media";

// Video.js needs the browser, so the player never renders on the server.
const IKVideoPlayer = dynamic(() => import("@imagekit/video-player/react").then((m) => m.IKVideoPlayer), {
  ssr: false,
  loading: () => <div className="aspect-video w-full bg-black" />,
});

const VIDEO_JS_OPTIONS = { controls: true, fluid: true, aspectRatio: "16:9", playbackRates: [0.75, 1, 1.25, 1.5] };

/**
 * ImageKit Video Player for one private lesson video: adaptive streaming
 * (HLS), auto-generated subtitles and chapters, and seek-bar thumbnails.
 * Every URL the player loads for the video is signed by the server, which
 * decides from the lesson id whether this viewer may watch.
 */
export function LessonPlayer({ lessonId, videoPath, poster }: { lessonId: string; videoPath?: string | null; poster: string }) {
  const options = useMemo(() => {
    if (!videoPath) return null;
    const video = fileUrl(videoPath);
    const ikOptions: IKPlayerOptions = {
      imagekitId: IMAGEKIT_ID,
      seekThumbnails: true,
      signerFn: async (url) => {
        if (!url.startsWith(`${video}`)) return url; // the poster is a public cover image
        const res = await signLessonUrl(lessonId, url);
        if (!res.ok) throw new Error(res.error);
        return res.url;
      },
    };
    const source: SourceOptions = {
      src: video,
      abs: { protocol: "hls", sr: [240, 360, 480, 720, 1080] },
      poster: { src: fileUrl(poster), transformation: [{ width: 1280 }] },
      chapters: true,
      textTracks: [{ autoGenerate: true, default: false }],
    };
    return { ikOptions, source };
  }, [lessonId, videoPath, poster]);

  if (!options) {
    return (
      <div className="grid aspect-video w-full place-items-center bg-black text-center text-white">
        <div>
          <VideoOff className="mx-auto size-10" strokeWidth={1.5} />
          <p className="display mt-4 text-xl">No video yet</p>
          <p className="mt-1 text-sm text-white/70">The coach hasn&apos;t uploaded this lesson.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="rw-player aspect-video w-full overflow-hidden bg-black">
      <IKVideoPlayer ikOptions={options.ikOptions} source={options.source} videoJsOptions={VIDEO_JS_OPTIONS} />
    </div>
  );
}
