import type { MediaRow } from "@/lib/types/database";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { normalizeQueryFilter } from "@/lib/utils/url";

export type MediaAspectFilter = "all" | "portrait" | "landscape" | "carousel";
export type MediaViewMode = "grid" | "3d";

export type GalleryFilters = {
  q: string;
  category: string | undefined;
  type: "all" | MediaRow["type"];
  aspect: MediaAspectFilter;
  view: MediaViewMode;
};

export const GALLERY_QUERY_LIMIT = 80;
/** Taati batas ukuran halaman pada gallery_media_page. */
export const GALLERY_PAGE_SIZE = 24;
export const GALLERY_PAGE_MAX = 60;

/** Gunakan parameter yang sama untuk kontrol, tautan kategori, dan paginasi. */
export function galleryQuery({ q, type, category, aspect, view }: GalleryFilters) {
  return {
    q: normalizeQueryFilter(q, GALLERY_QUERY_LIMIT),
    type: type === "all" ? undefined : type,
    category,
    aspect: aspect === "all" ? undefined : aspect,
    view: view === "grid" ? undefined : view,
  };
}

export function normalizeMediaAspect(
  value: string | undefined,
): MediaAspectFilter {
  if (value === "portrait" || value === "landscape" || value === "carousel") {
    return value;
  }
  return "all";
}

/**
 * Kontrak tunggal penyaringan bentuk visual media (Pola Sarang Laba-Laba):
 * dipakai bersama oleh server `/galeri`, `GaleriBrowser`, dan `AlbumDetailBrowser`
 * agar definisi Potret, Lanskap, dan Slide selalu identik lintas halaman.
 */
export function matchesMediaAspect(
  item: Pick<MediaWithSlideCount, "width" | "height" | "slide_count">,
  aspect: MediaAspectFilter,
): boolean {
  if (aspect === "all") return true;
  if (aspect === "carousel") return (item.slide_count ?? 1) > 1;
  const width = item.width ?? 0;
  const height = item.height ?? 0;
  if (width <= 0 || height <= 0) return false;
  if (aspect === "portrait") return height > width * 1.06;
  return width > height * 1.06;
}

/** Pencocokan kata kunci koleksi media (judul, keterangan, kategori, pengunggah). */
export function matchesMediaQuery(
  item: Pick<MediaRow, "title" | "caption" | "category" | "uploader_name">,
  query: string | undefined,
): boolean {
  const needle = query?.trim().toLocaleLowerCase();
  if (!needle) return true;
  const haystack =
    `${item.title ?? ""} ${item.caption ?? ""} ${item.category ?? ""} ${item.uploader_name ?? ""}`.toLocaleLowerCase();
  return haystack.includes(needle);
}
