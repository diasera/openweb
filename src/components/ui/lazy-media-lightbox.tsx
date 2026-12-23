"use client";

import dynamic from "next/dynamic";
import { onDemand } from "@/components/ui/on-demand";
import type { MediaLightboxProps } from "./media-lightbox";

const DynamicMediaLightbox = onDemand(() =>
  dynamic(() => import("./media-lightbox").then((mod) => mod.MediaLightbox), { ssr: false }),
);

/** Lazy wrapper untuk MediaLightbox — chunk tidak diunduh sebelum lightbox dibuka. */
export function LazyMediaLightbox(props: MediaLightboxProps) {
  if (!props.open) return null;
  return <DynamicMediaLightbox {...props} onLoadFailed={props.onClose} />;
}
