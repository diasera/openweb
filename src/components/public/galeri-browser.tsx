"use client";

import {
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { ImageIcon, RotateCcw } from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/segmented";
import { Masonry } from "@/components/ui/masonry";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { LazySpatialGallery3D } from "@/components/3d/lazy-3d";
import { MediaCard } from "@/components/public/media-card";
import { FilterChips } from "@/components/public/filter-chips";
import {
  MediaGridControls,
  type MediaGridDensity,
} from "@/components/public/media-grid-controls";
import {
  GALLERY_QUERY_LIMIT,
  galleryQuery,
  type GalleryFilters,
} from "@/lib/media/filter";
import { listReveal } from "@/components/motion";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { buildQueryHref } from "@/lib/utils/url";

/**
 * Penjelajah Galeri full-collection berbasis URL tanpa kotak filter berat:
 * - Kata kunci (`q`), jenis (`type`), kategori (`category`), bentuk (`aspect`),
 *   dan mode (`view`) disinkronkan ke URL agar pencarian menjangkau seluruh
 *   koleksi server (item ke-25+), dapat di-refresh, dan pulih saat Kembali.
 * - Pilihan Video selalu konsisten bila koleksi memiliki video di halaman mana pun.
 */
export function GaleriBrowser({
  media,
  totalCount,
  photoTotal,
  videoTotal,
  hasAnyVideos = false,
  filters,
  categories,
}: {
  media: MediaWithSlideCount[];
  totalCount: number;
  photoTotal: number;
  videoTotal: number;
  hasAnyVideos?: boolean;
  filters: GalleryFilters;
  categories: readonly string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useOptimistic(filters);
  const [draft, setDraft] = useState<string | null>(null);
  const [density, setDensity] = useState<MediaGridDensity>("comfortable");
  const debounceRef = useRef<number>(0);
  const draftQuery = draft ?? selected.q;
  const {
    q: activeQuery,
    type: activeType,
    category: activeCategory,
    aspect: activeAspect,
  } = filters;

  useEffect(() => {
    function discardDraft() {
      window.clearTimeout(debounceRef.current);
      setDraft(null);
    }
    window.addEventListener("popstate", discardDraft);
    return () => {
      window.clearTimeout(debounceRef.current);
      window.removeEventListener("popstate", discardDraft);
    };
  }, []);

  // Satu navigasi membawa semua pilihan terbaru, termasuk ketikan yang
  // belum dikirim. Timer lama tidak boleh menimpa tap atau tombol Kembali.
  function navigateFilters(patch: Partial<GalleryFilters>) {
    window.clearTimeout(debounceRef.current);
    const next = { ...selected, q: draftQuery, ...patch };
    const href = buildQueryHref("/galeri", galleryQuery(next));
    startTransition(() => {
      setSelected(next);
      setDraft(null);
      router.push(href as Route, { scroll: false });
    });
  }

  function handleQueryChange(next: string) {
    setDraft(next);
    window.clearTimeout(debounceRef.current);
    if (next.trim() === selected.q) return;
    debounceRef.current = window.setTimeout(() => navigateFilters({ q: next }), 280);
  }

  function handleResetAll() {
    navigateFilters({ q: "", type: "all", category: undefined, aspect: "all" });
  }

  const showTypeToggle = hasAnyVideos || activeType !== "all";
  const hasActiveFilters = Boolean(
    activeQuery.trim() ||
      activeType !== "all" ||
      activeCategory ||
      activeAspect !== "all",
  );

  const summaryParts: string[] = [];
  if (activeQuery.trim()) {
    summaryParts.push(`${totalCount} hasil untuk “${activeQuery.trim()}”`);
  } else {
    summaryParts.push(`${totalCount} pin`);
  }
  if (activeCategory) summaryParts.push(activeCategory);
  if (activeType === "all" && totalCount > 0) {
    if (videoTotal > 0 && photoTotal > 0) {
      summaryParts.push(`${photoTotal} foto · ${videoTotal} video`);
    } else if (videoTotal > 0) {
      summaryParts.push(`${videoTotal} video`);
    } else if (photoTotal > 0) {
      summaryParts.push(`${photoTotal} foto`);
    }
  } else if (activeType === "photo") {
    summaryParts.push("Foto");
  } else if (activeType === "video") {
    summaryParts.push("Video");
  }

  return (
    <div className="space-y-3.5" aria-busy={isPending || undefined}>
      {/* Baris kontrol apung ramping tanpa kotak pembungkus kaku */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <SearchInput
            value={draftQuery}
            onChange={handleQueryChange}
            maxLength={GALLERY_QUERY_LIMIT}
            placeholder="Cari judul, keterangan, kategori, atau pengunggah…"
            label="Cari media galeri"
          />
        </div>
        {showTypeToggle && (
          <div className="sm:w-56 sm:shrink-0">
            <Segmented
              value={selected.type}
              onChange={(type) => navigateFilters({ type })}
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

      <FilterChips
        basePath="/galeri"
        paramName="category"
        options={categories}
        activeValue={selected.category}
        preserveQuery={galleryQuery({ ...selected, q: draftQuery })}
        onSelect={(category) => navigateFilters({ category })}
      />

      <MediaGridControls
        aspect={selected.aspect}
        onAspectChange={(aspect) => navigateFilters({ aspect })}
        density={density}
        onDensityChange={setDensity}
        viewMode={selected.view}
        onViewModeChange={(view) => navigateFilters({ view })}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-muted tabular-nums">
          {summaryParts.join(" · ")}
          {isPending ? " · Memuat…" : ""}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetAll}
            className="text-primary-readable inline-flex items-center gap-1 font-semibold hover:underline"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>Atur ulang filter</span>
          </button>
        )}
      </div>

      {media.length === 0 ? (
        <EmptyState
          illustration={activeQuery.trim() ? "search" : "gallery"}
          icon={<ImageIcon className="h-8 w-8" />}
          title="Tidak ada media yang cocok"
          description="Coba ubah kata kunci pencarian atau longgarkan filter yang aktif."
          action={
            hasActiveFilters ? (
              <Button variant="outline" size="sm" onClick={handleResetAll}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Tampilkan semua media
              </Button>
            ) : undefined
          }
        />
      ) : selected.view === "3d" ? (
        <LazySpatialGallery3D items={media} />
      ) : (
        <Masonry density={density} itemCount={media.length}>
          {media.map((m, index) => (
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
