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
 * Kartu media fotografi-utama untuk Masonry (Beranda, Galeri, Album, Tersimpan):
 * - Foto tampil murni dari tepi ke tepi tanpa gradasi teks gelap permanen yang
 *   menutupi wajah; keterangan muncul tenang saat hover desktop atau di bawah
 *   kartu ketika `showMeta` aktif.
 * - Bebas tumpukan `preserve-3d` / `translateZ` berlapis agar scroll 24+ pin
 *   tetap terkunci 60–120fps di browser HP.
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
  /** Rentang rasio harmonis untuk pratinjau Sorotan Beranda agar kolom seimbang. */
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
    ? Math.max(0.82, Math.min(1.38, rawRatio))
    : rawRatio;
  const label = media.title?.trim() || media.caption?.trim() || null;
  const uploader = formatUploader(media.uploader_name);

  return (
    <MotionLink href={`/pin/${media.id}`} className="group block">
      <SharedMorph name={`pin-${media.id}`} enabled={enableMorph}>
        <div
          data-depth-tilt
          className="motion-card bg-surface-2 relative overflow-hidden rounded-pin ring-1 ring-inset ring-black/8 shadow-[0_6px_22px_-12px_rgb(15_23_42/0.22)] dark:ring-white/12 dark:shadow-[0_12px_28px_-14px_rgb(0_0_0/0.62)]"
          style={{ aspectRatio: ratio }}
        >
          <MediaPreview
            media={media}
            alt={label ?? `Media oleh ${uploader}`}
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 288px, 280px"
            seed={media.id}
            priority={priority}
            className="motion-media-image"
          />
          <span className="media-tint" aria-hidden="true" />
          <MediaBadges type={media.type} slideCount={media.slide_count} />

          {!showMeta && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-2 rounded-b-pin bg-linear-to-t from-black/72 via-black/18 to-transparent px-3 pb-2.5 pt-8 opacity-0 transition-[opacity,transform] duration-250 group-hover:translate-y-0 group-hover:opacity-100 lg:block">
              {label && (
                <p className="line-clamp-1 text-caption1 font-semibold text-white">
                  {label}
                </p>
              )}
              <p className="truncate text-[11px] tabular-nums text-white/80">
                {uploader} · <RelativeTime iso={media.created_at} />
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
