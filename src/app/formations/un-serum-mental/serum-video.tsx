"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { CoursePreviewVideo } from "../[slug]/course-preview-video";

export type SerumVideo =
  { kind: "youtube"; embedUrl: string } | { kind: "file"; src: string };

// The presentation video (config/serum-mental-page.ts
// COURSE_PRESENTATION_VIDEO_URL, else the admin's preview video). Nothing
// is downloaded before a tap: a thumbnail with a play button, then the
// player — YouTube through the course pages' own cropped player, a video
// file through the browser's (inline on phones, full controls).
export function SerumVideoPlayer({
  video,
  thumbnailUrl,
  title,
}: {
  video: SerumVideo;
  thumbnailUrl: string | null;
  title: string;
}) {
  const [playing, setPlaying] = useState(false);

  if (video.kind === "youtube") {
    return (
      <CoursePreviewVideo
        embedUrl={video.embedUrl}
        thumbnailUrl={thumbnailUrl}
        courseTitle={title}
      />
    );
  }

  const frame =
    "relative block aspect-video w-full overflow-hidden rounded-3xl bg-black shadow-xl";

  if (playing) {
    return (
      <div className={frame}>
        <video
          src={video.src}
          poster={thumbnailUrl ?? undefined}
          controls
          autoPlay
          playsInline
          className="size-full object-contain"
        >
          Ton navigateur ne peut pas lire cette vidéo.
        </video>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={`Regarder la présentation de la formation « ${title} »`}
      className={`${frame} group cursor-pointer`}
    >
      {thumbnailUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage, no remotePatterns configured (same as course-cover.tsx)
        <img
          src={thumbnailUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors group-hover:bg-black/25">
        <span className="bg-brand-accent text-brand-accent-foreground flex size-16 items-center justify-center rounded-full shadow-lg transition-transform group-hover:scale-105 sm:size-20">
          <Play className="ml-1 size-7 fill-current sm:size-9" />
        </span>
      </span>
    </button>
  );
}
