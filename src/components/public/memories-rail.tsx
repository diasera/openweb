import { MotionLink, staggerDelay } from "@/components/motion";
import { HorizontalRail } from "@/components/ui/horizontal-rail";
import { MediaPreview } from "@/components/ui/media-preview";
import { zonedParts } from "@/lib/utils/time";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { MediaBadges } from "./media-badges";

function yearsAgoLabel(iso: string): string {
  const years = zonedParts(new Date()).year - zonedParts(new Date(iso)).year;
  return years <= 1 ? "1 tahun lalu" : `${years} tahun lalu`;
}

/**
 * "Kenangan hari ini": rail horizontal media pada tanggal yang sama tahun-tahun
 * lalu memakai `HorizontalRail` bersama dengan bingkai optik 1px.
 */
export function MemoriesRail({ media }: { media: MediaWithSlideCount[] }) {
  return (
    <HorizontalRail
      showArrows={media.length > 3}
      prevLabel="Geser kenangan ke kiri"
      nextLabel="Geser kenangan ke kanan"
      trackClassName="-mx-4 scroll-px-4 gap-3 px-4 pb-1 lg:-mx-6 lg:scroll-px-6 lg:px-6"
    >
      {media.map((item, index) => (
        <MotionLink
          key={item.id}
          href={`/pin/${item.id}`}
          data-depth-tilt
          className="group animate-rise motion-pressable relative aspect-3/4 w-32 shrink-0 overflow-hidden rounded-pin ring-1 ring-inset ring-black/8 dark:ring-white/12 sm:w-40"
          style={{ animationDelay: staggerDelay(index, 50) }}
        >
          <MediaPreview
            media={item}
            alt={item.title ?? item.caption ?? "Kenangan"}
            sizes="160px"
            seed={item.id}
            className="motion-media-image"
          />
          <span className="media-tint" aria-hidden="true" />
          <MediaBadges type={item.type} slideCount={item.slide_count} />
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent p-2.5 pt-10">
            <p className="text-caption2 font-semibold uppercase tracking-wide text-white/85">
              {yearsAgoLabel(item.created_at)}
            </p>
            {item.title && (
              <p className="line-clamp-1 text-footnote font-semibold text-white">{item.title}</p>
            )}
          </div>
        </MotionLink>
      ))}
    </HorizontalRail>
  );
}
