"use client";

import { useMemo, useState } from "react";
import { Images, Play } from "lucide-react";
import { LazySpatialGallery3D } from "@/components/3d/lazy-3d";
import { MediaCard } from "@/components/public/media-card";
import {
  matchesMediaAspectFilter,
  MediaGridControls,
  type MediaAspectFilter,
  type MediaGridDensity,
  type MediaViewMode,
} from "@/components/public/media-grid-controls";
import { listReveal } from "@/components/motion";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LazyMediaLightbox } from "@/components/ui/lazy-media-lightbox";
import { Masonry } from "@/components/ui/masonry";
import type { MediaSlide, MediaWithSlideCount } from "@/lib/media/slides";

/**
 * Penjelajah isi Album: memakai `MediaGridControls` terpusat (filter bentuk +
 * kepadatan Masonry) serta tombol Slideshow teater layar penuh via `MediaLightbox`.
 */
export function AlbumDetailBrowser({
  media,
  albumTitle,
}: {
  media: MediaWithSlideCount[];
  albumTitle: string;
}) {
  const [aspect, setAspect] = useState<MediaAspectFilter>("all");
  const [density, setDensity] = useState<MediaGridDensity>("comfortable");
  const [viewMode, setViewMode] = useState<MediaViewMode>("grid");
  const [slideshowOpen, setSlideshowOpen] = useState(false);

  const visible = useMemo(
    () => media.filter((item) => matchesMediaAspectFilter(item, aspect)),
    [aspect, media],
  );

  const slides = useMemo<MediaSlide[]>(
    () =>
      visible.map((item) => ({
        id: item.id,
        type: item.type,
        url: item.url,
        mime_type: item.mime_type,
        width: item.width,
        height: item.height,
      })),
    [visible],
  );

  if (media.length === 0) {
    return (
      <EmptyState
        icon={<Images className="h-8 w-8" />}
        title="Album masih kosong"
        description="Foto dan video acara ini akan tampil setelah disetujui admin."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MediaGridControls
          aspect={aspect}
          onAspectChange={setAspect}
          density={density}
          onDensityChange={setDensity}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          className="flex-1"
        />
        {slides.length > 0 && (
          <button
            type="button"
            onClick={() => setSlideshowOpen(true)}
            className={buttonClass({
              variant: "outline",
              size: "sm",
              className: "shrink-0 gap-1.5 text-xs",
            })}
          >
            <Play className="size-3.5 fill-current" aria-hidden="true" />
            Slideshow
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          illustration="search"
          icon={<Images className="h-7 w-7" />}
          title="Tidak ada media yang cocok"
          description="Pilih filter bentuk lain untuk menampilkan isi album ini."
        />
      ) : viewMode === "3d" ? (
        <LazySpatialGallery3D items={visible} />
      ) : (
        <Masonry density={density}>
          {visible.map((item, index) => (
            <div key={item.id} {...listReveal(index)}>
              <MediaCard
                media={item}
                showMeta={density === "comfortable"}
                priority={index < 2}
              />
            </div>
          ))}
        </Masonry>
      )}

      <LazyMediaLightbox
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        slides={slides}
        label={albumTitle}
      />
    </div>
  );
}
