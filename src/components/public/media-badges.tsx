import { GalleryHorizontalEnd, Play } from "lucide-react";
import type { MediaType } from "@/lib/types/database";

/**
 * Badge di atas pratinjau pin: video di kiri, jumlah item carousel di kanan.
 * Proporsi kompak di mobile agar tidak mendominasi foto lanskap pendek.
 */
export function MediaBadges({
  type,
  slideCount = 1,
}: {
  type: MediaType;
  slideCount?: number;
}) {
  return (
    <>
      {type === "video" && (
        <span className="media-badge absolute left-2 top-2 grid size-6 place-items-center rounded-full sm:size-7">
          <Play className="size-3 fill-current sm:size-3.5" aria-hidden="true" />
          <span className="sr-only">Video</span>
        </span>
      )}
      {slideCount > 1 && (
        <span className="media-badge absolute right-2 top-2 flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold tabular-nums sm:h-7 sm:text-caption1">
          <GalleryHorizontalEnd className="size-3 sm:size-3.5" aria-hidden="true" />
          {slideCount}
          <span className="sr-only"> item</span>
        </span>
      )}
    </>
  );
}
