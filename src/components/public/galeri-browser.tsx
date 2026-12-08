"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { ImageIcon } from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/segmented";
import { Masonry } from "@/components/ui/masonry";
import { EmptyState } from "@/components/ui/empty-state";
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
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { buildQueryHref } from "@/lib/utils/url";

type Filter = "all" | "photo" | "video";

/**
 * Galeri kurasi dengan bilah kontrol ringkas 2 baris:
 * - Baris 1: Pencarian + filter jenis (otomatis tersembunyi bila tak ada video) + kepadatan grid.
 * - Baris 2: Kategori + bentuk visual, lalu langsung masuk ke foto.
 */
export function GaleriBrowser({
  media,
  totalCount,
  activeType = "all",
  activeCategory,
  categoryBar,
}: {
  media: MediaWithSlideCount[];
  totalCount?: number;
  activeType?: Filter;
  activeCategory?: string;
  categoryBar?: ReactNode;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [q, setQ] = useState("");
  const [aspectFilter, setAspectFilter] = useState<MediaAspectFilter>("all");
  const [density, setDensity] = useState<MediaGridDensity>("comfortable");
  const [viewMode, setViewMode] = useState<MediaViewMode>("grid");
  const [optimisticType, setOptimisticType] = useState<Filter | null>(null);
  const filter = optimisticType ?? activeType;

  function handleTypeChange(next: Filter) {
    setOptimisticType(next);
    startTransition(() => {
      router.push(
        buildQueryHref("/galeri", {
          type: next === "all" ? undefined : next,
          category: activeCategory,
        }) as Route,
      );
      setOptimisticType(null);
    });
  }

  const photos = media.filter((m) => m.type === "photo").length;
  const videos = media.filter((m) => m.type === "video").length;
  const showTypeToggle = videos > 0 || activeType !== "all";

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return media.filter((m) => {
      if (filter !== "all" && m.type !== filter) return false;
      if (!matchesMediaAspectFilter(m, aspectFilter)) return false;
      if (
        query &&
        !`${m.title ?? ""} ${m.caption ?? ""} ${m.category ?? ""} ${m.uploader_name ?? ""}`
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [aspectFilter, filter, media, q]);

  const isClientFiltered = Boolean(q.trim() || aspectFilter !== "all");

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Cari judul, kategori, atau pengunggah…"
            label="Cari media galeri"
          />
        </div>
        {showTypeToggle && (
          <div className="sm:w-56 sm:shrink-0">
            <Segmented
              value={filter}
              onChange={handleTypeChange}
              label="Jenis media"
              options={[
                { label: "Semua", value: "all" },
                { label: "Foto", value: "photo" },
                { label: "Video", value: "video" },
              ]}
            />
          </div>
        )}
      </div>

      {categoryBar}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <MediaGridControls
          aspect={aspectFilter}
          onAspectChange={setAspectFilter}
          density={density}
          onDensityChange={setDensity}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          className="flex-1"
        />
      </div>

      <p className="text-muted text-xs">
        {isClientFiltered
          ? `Menampilkan ${filtered.length} dari ${media.length} pin`
          : `${totalCount ?? media.length} pin`}
        {activeCategory
          ? ` · ${activeCategory}`
          : !isClientFiltered
            ? videos > 0
              ? ` · ${photos} foto · ${videos} video`
              : ` · ${photos} foto`
            : ""}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          illustration={q.trim() ? "search" : "gallery"}
          icon={<ImageIcon className="h-8 w-8" />}
          title="Tidak ada media yang cocok"
          description="Coba ubah kata kunci pencarian atau setel ulang filter bentuk."
        />
      ) : viewMode === "3d" ? (
        <LazySpatialGallery3D items={filtered} />
      ) : (
        <Masonry density={density} itemCount={filtered.length}>
          {filtered.map((m, index) => (
            <div key={m.id} {...listReveal(index)}>
              <MediaCard
                media={m}
                showMeta={density === "comfortable"}
                priority={index < 2}
              />
            </div>
          ))}
        </Masonry>
      )}
    </div>
  );
}
