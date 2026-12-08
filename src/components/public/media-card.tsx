import { MotionLink, SharedMorph } from "@/components/motion";
import {
  MEDIA_ASPECT_LIMITS,
  mediaDisplayAspectRatio,
} from "@/lib/media/display";
import { MediaPreview } from "@/components/ui/media-preview";
import { RelativeTime } from "@/components/ui/relative-time";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { MediaBadges } from "./media-badges";

function formatUploader(raw: string | null | undefined): string {
  const cleaned = raw?.trim();
  if (!cleaned || /^anonymous$/i.test(cleaned)) return "Anonim";
  return cleaned;
}

/**
 * Kartu media untuk masonry dengan anatomi pin galeri masonry: tinggi mengikuti
 * rasio asli, radius 16px, tint tipis, tilt 3D + pantulan cahaya mengikuti
 * kursor. Pin tanpa judul/caption tidak lagi menampilkan teks "Tanpa judul"
 * berulang agar galeri terasa terkurasi dan bersih.
 */
export function MediaCard({
  media,
  showMeta,
  balancedAspect = false,
  enableMorph = true,
  priority = false,
}: {
  media: MediaWithSlideCount;
  showMeta?: boolean;
  /** Rentang rasio harmonis untuk pratinjau Sorotan Beranda agar 3 kolom seimbang. */
  balancedAspect?: boolean;
  enableMorph?: boolean;
  priority?: boolean;
}) {
  const rawRatio = mediaDisplayAspectRatio(
    media.width,
    media.height,
    3 / 4,
    MEDIA_ASPECT_LIMITS.card,
  );
  const ratio = balancedAspect
    ? Math.max(0.85, Math.min(1.35, rawRatio))
    : rawRatio;
  const label = media.title?.trim() || media.caption?.trim() || null;
  const overlayCaption = !showMeta ? media.caption?.trim() || null : null;
  const uploader = formatUploader(media.uploader_name);

  return (
    <MotionLink href={`/pin/${media.id}`} className="group block">
      <SharedMorph name={`pin-${media.id}`} enabled={enableMorph}>
        <div
          data-depth-tilt
          className="spatial-3d spatial-3d-slab relative rounded-pin"
          style={{ aspectRatio: ratio }}
        >
          <div className="spatial-layer-back bg-surface-2 absolute inset-0 overflow-hidden rounded-pin ring-1 ring-inset ring-black/8 dark:ring-white/12">
            <MediaPreview
              media={media}
              alt={label ?? `Media oleh ${uploader}`}
              sizes="(max-width: 767px) 50vw, (max-width: 1023px) 288px, 280px"
              seed={media.id}
              priority={priority}
              className="motion-media-image"
            />
            <span className="media-tint" aria-hidden="true" />
          </div>

          <div className="spatial-layer-mid pointer-events-none absolute inset-0">
            <MediaBadges type={media.type} slideCount={media.slide_count} />
          </div>

          {overlayCaption ? (
            <div className="spatial-layer-mid pointer-events-none absolute inset-x-0 bottom-0 rounded-b-pin bg-linear-to-t from-black/74 via-black/18 to-transparent p-2.5 pt-6">
              <p className="line-clamp-2 text-caption1 font-medium text-white">
                {overlayCaption}
              </p>
            </div>
          ) : (
            !showMeta && (
              <div className="spatial-layer-mid pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-2 rounded-b-pin bg-linear-to-t from-black/72 via-black/20 to-transparent p-2.5 pt-6 opacity-0 transition-[opacity,transform] duration-250 group-hover:translate-y-0 group-hover:opacity-100 lg:block">
                <p className="truncate text-caption2 font-semibold text-white/95">
                  {uploader}
                </p>
                <p className="text-[11px] tabular-nums text-white/75">
                  <RelativeTime iso={media.created_at} />
                </p>
              </div>
            )
          )}
        </div>
      </SharedMorph>

      {showMeta && (
        <div className="px-1 pb-1 pt-2">
          {label && (
            <p className="line-clamp-1 text-footnote font-semibold leading-snug">
              {label}
            </p>
          )}
          <p className="text-muted text-caption1 leading-snug">
            {uploader} · <RelativeTime iso={media.created_at} />
          </p>
        </div>
      )}
    </MotionLink>
  );
}
