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
 * Kartu media untuk masonry dengan anatomi pin Pinterest: tinggi mengikuti
 * rasio asli, radius 16px, tint tipis, tilt 3D + pantulan cahaya mengikuti
 * kursor. Pin tanpa judul/caption tidak lagi menampilkan teks "Tanpa judul"
 * berulang agar galeri terasa terkurasi dan bersih.
 */
export function MediaCard({
  media,
  showMeta,
  enableMorph = true,
}: {
  media: MediaWithSlideCount;
  showMeta?: boolean;
  enableMorph?: boolean;
}) {
  const ratio = mediaDisplayAspectRatio(
    media.width,
    media.height,
    3 / 4,
    MEDIA_ASPECT_LIMITS.card,
  );
  const label = media.title?.trim() || media.caption?.trim() || null;
  const overlayCaption = !showMeta ? media.caption?.trim() || null : null;
  const uploader = formatUploader(media.uploader_name);

  return (
    <MotionLink href={`/pin/${media.id}`} className="group block">
      <SharedMorph name={`pin-${media.id}`} enabled={enableMorph}>
        <div
          data-depth-tilt
          className="bg-surface-2 relative overflow-hidden rounded-pin"
          style={{ aspectRatio: ratio }}
        >
          <MediaPreview
            media={media}
            alt={label ?? `Media oleh ${uploader}`}
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 288px, 280px"
            seed={media.id}
            className="motion-media-image"
          />
          <span className="media-tint" aria-hidden="true" />

          <MediaBadges type={media.type} slideCount={media.slide_count} />

          {overlayCaption && (
            <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/72 via-black/15 to-transparent p-2.5 pt-6">
              <p className="line-clamp-2 text-caption1 font-medium text-white">
                {overlayCaption}
              </p>
            </div>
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
