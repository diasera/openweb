"use client";

import dynamic from "next/dynamic";
import type { MediaLightboxProps } from "./media-lightbox";

const DynamicMediaLightbox = dynamic(
  () => import("./media-lightbox").then((mod) => mod.MediaLightbox),
  { ssr: false },
);

/** Lazy wrapper untuk MediaLightbox — chunk tidak diunduh sebelum lightbox dibuka. */
export function LazyMediaLightbox(props: MediaLightboxProps) {
  if (!props.open) return null;
  return <DynamicMediaLightbox {...props} />;
}
