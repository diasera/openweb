import { cache } from "react";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type {
  CommentRow,
  GalleryMediaPage,
  MediaRow,
  PublicMediaColumns,
} from "@/lib/types/database";
import { SAVED_ITEM_LIMITS, UPLOAD_LIMITS } from "@/lib/constants";
import { normalizeStringList } from "@/lib/site-config";
import { isUuid } from "@/lib/utils/id";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import { zonedParts, SITE_TIME_ZONE } from "@/lib/utils/time";
import {
  composeMediaSlides,
  PUBLIC_MEDIA_SLIDE_COLUMNS,
  type MediaSlide,
  type MediaWithSlideCount,
} from "@/lib/media/slides";
import {
  GALLERY_PAGE_MAX,
  GALLERY_PAGE_SIZE,
  matchesMediaAspect,
  matchesMediaQuery,
  type MediaAspectFilter,
} from "@/lib/media/filter";
import { DEMO_COMMENTS, DEMO_MEDIA, DEMO_MEDIA_SLIDES } from "./demo";
import { optionalRead, unwrap, unwrapCount, unwrapFeature } from "./read";

export type MediaListFilter = {
  /** Batasi ke satu album (halaman album). */
  albumId?: string;
  /** Filter jenis media (foto/video). */
  type?: MediaRow["type"];
  /** Filter kategori media. */
  category?: string;
};

type MediaRange = MediaListFilter & {
  limit?: number;
  offset?: number;
};

type GalleryOptions = MediaRange & {
  query?: string;
  aspect?: MediaAspectFilter;
};

export type PublicMediaListOptions = MediaRange & {
  pinnedOnly?: boolean;
  /** Badge carousel di kartu; matikan untuk daftar besar tanpa UI (sitemap). */
  slideCounts?: boolean;
};

export type ApprovedMediaPageResult = Omit<GalleryMediaPage, "items"> & {
  items: MediaWithSlideCount[];
};

/** Komentar versi publik: tanpa IP/device. */
export type PublicComment = Pick<
  CommentRow,
  "id" | "author_name" | "content" | "created_at"
>;

const CATEGORY_FILTER_LIMIT = 24;
const MEMORY_LIMIT = 12;
const COMMENT_DISPLAY_LIMIT = 100;

const PUBLIC_MEDIA_COLUMNS_LEGACY =
  "id, type, title, category, url, mime_type, caption, uploader_name, status, is_pinned, allow_comments, source, width, height, created_at" as const;

const PUBLIC_MEDIA_COLUMNS =
  `${PUBLIC_MEDIA_COLUMNS_LEGACY}, album_id` as const;

function matchesMediaFilter(
  item: MediaWithSlideCount,
  filter: GalleryOptions & { pinnedOnly?: boolean },
): boolean {
  if (item.status !== "approved") return false;
  if (filter.pinnedOnly && !item.is_pinned) return false;
  if (filter.albumId && item.album_id !== filter.albumId) return false;
  if (filter.type && item.type !== filter.type) return false;
  if (
    filter.category &&
    item.category?.toLocaleLowerCase() !== filter.category.toLocaleLowerCase()
  ) {
    return false;
  }
  if (filter.query && !matchesMediaQuery(item, filter.query)) return false;
  if (filter.aspect && filter.aspect !== "all" && !matchesMediaAspect(item, filter.aspect)) {
    return false;
  }
  return true;
}

/** Urutan dan hitungan mode demo mengikuti kontrak gallery_media_page. */
export function filterMediaCollection(
  collection: readonly MediaWithSlideCount[],
  options: GalleryOptions & { pinnedOnly?: boolean } = {},
): ApprovedMediaPageResult {
  const {
    limit = GALLERY_PAGE_SIZE,
    offset = 0,
    pinnedOnly = false,
    albumId,
    type,
    category,
    query,
    aspect = "all",
  } = options;

  const hasAnyVideos = collection.some((item) => item.status === "approved" && item.type === "video");
  const filter = { pinnedOnly, albumId, type, category, query, aspect };
  const matched = collection.filter((item) => matchesMediaFilter(item, filter));
  matched.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    const timeDiff =
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });

  const videoTotal = matched.filter((item) => item.type === "video").length;
  return {
    items: matched.slice(offset, offset + limit),
    total: matched.length,
    photoTotal: matched.length - videoTotal,
    videoTotal,
    hasAnyVideos,
  };
}

function publicMediaRow(
  row: Omit<PublicMediaColumns, "album_id"> & { album_id?: string | null },
): MediaRow {
  return {
    ...row,
    album_id: row.album_id ?? null,
    ip_address: null,
    reviewed_by: null,
    reviewed_at: null,
  };
}

/** Badge bersifat opsional. Saat menyaring Slide, jumlahnya harus lengkap. */
async function withSlideCounts(
  rows: MediaRow[],
  required = false,
): Promise<MediaWithSlideCount[]> {
  if (rows.length === 0) return rows;
  const countSlides = (mediaIds: readonly string[]) => {
    const counts = new Map<string, number>();
    for (const id of mediaIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return rows.map((row) => ({ ...row, slide_count: 1 + (counts.get(row.id) ?? 0) }));
  };
  if (!isSupabaseConfigured()) {
    return countSlides(DEMO_MEDIA_SLIDES.map((slide) => slide.media_id));
  }
  const readCounts = async () => {
    const sb = createPublicSupabase();
    const ids = rows.map((row) => row.id);
    const slideIds: string[] = [];
    for (;;) {
      const query = sb
        .from("media_slides")
        .select("media_id", required ? { count: "exact" } : {})
        .in("media_id", ids);
      if (required) {
        const end = ids.length * (UPLOAD_LIMITS.mediaPerPost - 1) - 1;
        query.order("media_id").order("position").range(slideIds.length, end);
      }
      const result = await query;
      const slides = unwrapFeature("media-slide-counts", result, []);
      for (const slide of slides) slideIds.push(slide.media_id);
      if (!slides.length || slideIds.length >= (result.count ?? 0)) break;
    }
    return countSlides(slideIds);
  };
  return required ? readCounts() : optionalRead("media-slide-counts", readCounts, rows);
}

export const getMediaById = cache(async (id: string): Promise<MediaRow | null> => {
  if (!isSupabaseConfigured()) {
    return DEMO_MEDIA.find((m) => m.id === id) ?? null;
  }
  if (!isUuid(id)) return null;
  const sb = createPublicSupabase();
  const primary = await sb
    .from("media")
    .select(PUBLIC_MEDIA_COLUMNS)
    .eq("id", id)
    .eq("status", "approved")
    .maybeSingle();
  if (primary.error && isSchemaOutdatedError(primary.error)) {
    const legacy = unwrap(
      "media-by-id",
      await sb
        .from("media")
        .select(PUBLIC_MEDIA_COLUMNS_LEGACY)
        .eq("id", id)
        .eq("status", "approved")
        .maybeSingle(),
    );
    return legacy ? publicMediaRow(legacy) : null;
  }
  const data = unwrap("media-by-id", primary);
  return data ? publicMediaRow(data) : null;
});

/** Seluruh item carousel pin (sampul + slide) untuk halaman detail. */
export async function getMediaSlides(media: MediaRow): Promise<MediaSlide[]> {
  if (!isSupabaseConfigured()) {
    return composeMediaSlides(
      media,
      DEMO_MEDIA_SLIDES.filter((slide) => slide.media_id === media.id),
    );
  }
  const slides = unwrapFeature(
    "media-slides",
    await createPublicSupabase()
      .from("media_slides")
      .select(PUBLIC_MEDIA_SLIDE_COLUMNS)
      .eq("media_id", media.id)
      .order("position", { ascending: true }),
    [],
  );
  return composeMediaSlides(media, slides);
}

export async function getApprovedMediaCount(
  options?: string | MediaListFilter,
): Promise<number> {
  const filter: MediaListFilter =
    typeof options === "string" ? { albumId: options } : (options ?? {});
  if (!isSupabaseConfigured()) {
    return DEMO_MEDIA.filter((item) => matchesMediaFilter(item, filter)).length;
  }
  let query = createPublicSupabase()
    .from("media")
    .select("id", { count: "exact", head: true })
    .eq("status", "approved");
  if (filter.albumId) query = query.eq("album_id", filter.albumId);
  if (filter.type) query = query.eq("type", filter.type);
  if (filter.category) query = query.eq("category", filter.category);
  return unwrapCount("media-count", await query);
}

export async function getApprovedMediaCategories(): Promise<string[]> {
  if (!isSupabaseConfigured()) {
    return normalizeStringList(
      DEMO_MEDIA.flatMap((row) => (row.category ? [row.category] : [])),
      CATEGORY_FILTER_LIMIT,
    );
  }
  const data = unwrap(
    "media-categories",
    await createPublicSupabase()
      .from("media")
      .select("category")
      .eq("status", "approved")
      .not("category", "is", null)
      .order("created_at", { ascending: false })
      .limit(200),
  );
  return normalizeStringList(
    (data ?? []).flatMap((row) => (row.category ? [row.category] : [])),
    CATEGORY_FILTER_LIMIT,
  );
}

/** Media publik approved; homepage dapat meminta hanya item yang dipin. */
export async function getApprovedMedia({
  limit = 60,
  offset = 0,
  pinnedOnly = false,
  albumId,
  type,
  category,
  slideCounts = true,
}: PublicMediaListOptions = {}): Promise<MediaWithSlideCount[]> {
  if (!isSupabaseConfigured()) {
    const media = DEMO_MEDIA.filter((item) =>
      matchesMediaFilter(item, { pinnedOnly, albumId, type, category }),
    ).slice(offset, offset + limit);
    return slideCounts ? withSlideCounts(media) : media;
  }
  const sb = createPublicSupabase();
  const buildQuery = (columns: string) => {
    let query = sb
      .from("media")
      .select(columns)
      .eq("status", "approved");
    if (pinnedOnly) query = query.eq("is_pinned", true);
    if (albumId) query = query.eq("album_id", albumId);
    if (type) query = query.eq("type", type);
    if (category) query = query.eq("category", category);
    return query
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + limit - 1);
  };

  const primary = await buildQuery(PUBLIC_MEDIA_COLUMNS);
  if (primary.error && isSchemaOutdatedError(primary.error)) {
    const legacy = unwrap(
      "approved-media",
      await buildQuery(PUBLIC_MEDIA_COLUMNS_LEGACY),
    );
    const rows = ((legacy ?? []) as unknown as Array<Omit<PublicMediaColumns, "album_id">>).map(
      publicMediaRow,
    );
    return slideCounts ? withSlideCounts(rows) : rows;
  }
  const data = unwrap("approved-media", primary);
  const rows = ((data ?? []) as unknown as PublicMediaColumns[]).map(publicMediaRow);
  return slideCounts ? withSlideCounts(rows) : rows;
}

/**
 * Skema lama tanpa RPC. Baca kandidat berurutan per kelompok, simpan hanya
 * halaman yang diminta. Batas respons API dapat lebih rendah dari ukuran
 * kelompok, jadi majukan posisi sebanyak baris yang benar-benar diterima.
 */
async function legacyGalleryPage({
  limit, offset, albumId, type, category, query, aspect,
}: GalleryOptions & { limit: number; offset: number }): Promise<ApprovedMediaPageResult> {
  const filter = { albumId, type, category };
  const [candidates, videos] = await Promise.all([
    getApprovedMediaCount(filter),
    getApprovedMediaCount({ type: "video" }),
  ]);
  const hasAnyVideos = videos > 0;
  if (!query && aspect === "all") {
    const filteredVideoCount = () => {
      if (type === "video") return candidates;
      if (type === "photo" || !hasAnyVideos) return 0;
      if (!albumId && !category) return videos;
      return getApprovedMediaCount({ ...filter, type: "video" });
    };
    const [items, videoTotal] = await Promise.all([
      offset < candidates ? getApprovedMedia({ ...filter, limit, offset }) : [],
      filteredVideoCount(),
    ]);
    return { items, total: candidates, photoTotal: candidates - videoTotal, videoTotal, hasAnyVideos };
  }

  const items: MediaWithSlideCount[] = [];
  let total = 0;
  let videoTotal = 0;
  const needSlides = aspect === "carousel";
  const advancedFilter = { query, aspect };
  for (let start = 0; start < candidates; ) {
    const rows = await getApprovedMedia({
      ...filter,
      offset: start,
      limit: needSlides ? GALLERY_PAGE_MAX : 500,
      slideCounts: false,
    });
    const batch = needSlides ? await withSlideCounts(rows, true) : rows;
    if (!batch.length) break;
    start += batch.length;
    for (const row of batch) {
      if (!matchesMediaFilter(row, advancedFilter)) continue;
      if (total >= offset && items.length < limit) items.push(row);
      if (row.type === "video") videoTotal++;
      total++;
    }
  }
  return {
    items: needSlides ? items : await withSlideCounts(items),
    total,
    photoTotal: total - videoTotal,
    videoTotal,
    hasAnyVideos,
  };
}

/** Filter seluruh koleksi sebelum paginasi. RPC mengembalikan hanya kartu pada halaman ini. */
export async function getApprovedMediaPage({
  limit = GALLERY_PAGE_SIZE,
  offset = 0,
  albumId,
  type,
  category,
  query,
  aspect = "all",
}: GalleryOptions = {}): Promise<ApprovedMediaPageResult> {
  const options = {
    limit: Math.max(1, Math.min(limit, GALLERY_PAGE_MAX)),
    offset: Math.max(0, offset),
    albumId,
    type,
    category,
    aspect,
    query: query?.trim() || undefined,
  };
  if (!isSupabaseConfigured()) {
    return filterMediaCollection(await withSlideCounts(DEMO_MEDIA), options);
  }

  const result = await createPublicSupabase().rpc("gallery_media_page", {
    p_limit: options.limit,
    p_offset: options.offset,
    p_album_id: albumId,
    p_type: type,
    p_category: category,
    p_query: options.query,
    p_aspect: aspect,
  });
  if (result.error && isSchemaOutdatedError(result.error)) {
    return legacyGalleryPage(options);
  }
  const page = unwrap("gallery-media-page", result);
  if (!page) throw new Error("Hasil halaman galeri tidak tersedia.");
  return { ...page, items: page.items.map(publicMediaRow) };
}

/** Baris ringkas pin dalam satu album untuk navigasi Sebelumnya/Berikutnya di /pin/[id]. */
export type AlbumPeerLink = Pick<
  MediaRow,
  "id" | "title" | "caption" | "type" | "category" | "uploader_name" | "created_at"
>;

/** Batas baca tetangga album; album yang lebih besar tidak diberi nomor urut. */
export const ALBUM_PEER_LIMIT = 120;

/** Di-cache per request: metadata, halaman, dan kartu sosial pin berbagi satu query. */
export const getAlbumPeerLinks = cache(async (albumId: string): Promise<AlbumPeerLink[]> => {
  if (!isSupabaseConfigured()) {
    return DEMO_MEDIA.filter((item) => item.album_id === albumId)
      .slice(0, ALBUM_PEER_LIMIT)
      .map(({ id, title, caption, type, category, uploader_name, created_at }) => ({
        id,
        title,
        caption,
        type,
        category,
        uploader_name,
        created_at,
      }));
  }
  if (!isUuid(albumId)) return [];
  return unwrapFeature(
    "album-peer-links",
    await createPublicSupabase()
      .from("media")
      .select("id, title, caption, type, category, uploader_name, created_at")
      .eq("status", "approved")
      .eq("album_id", albumId)
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(ALBUM_PEER_LIMIT),
    [],
  );
});

/**
 * Tanggal pembaruan isi pin approved untuk <lastmod> sitemap, urutannya sama
 * dengan getApprovedMedia. Dibaca terpisah agar database yang belum menjalankan
 * schema.sql terbaru tetap memakai created_at tanpa menggagalkan bacaan utama.
 */
export async function getApprovedMediaUpdatedAt(
  limit: number,
): Promise<Map<string, string>> {
  if (!isSupabaseConfigured()) return new Map();
  const rows = unwrapFeature(
    "media-updated-at",
    await createPublicSupabase()
      .from("media")
      .select("id, updated_at")
      .eq("status", "approved")
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(limit),
    [],
  );
  return new Map(
    rows.flatMap((row) => (row.updated_at ? [[row.id, row.updated_at] as const] : [])),
  );
}

/** Pin approved berdasarkan daftar id, mengikuti urutan permintaan. */
export async function getMediaByIds(
  ids: readonly string[],
): Promise<MediaWithSlideCount[]> {
  const unique = [...new Set(ids)].slice(0, SAVED_ITEM_LIMITS.idsPerRequest);
  if (unique.length === 0) return [];
  if (!isSupabaseConfigured()) {
    return withSlideCounts(
      unique.flatMap((id) => DEMO_MEDIA.find((item) => item.id === id) ?? []),
    );
  }
  const valid = unique.filter(isUuid);
  if (valid.length === 0) return [];
  const data = unwrap(
    "media-by-ids",
    await createPublicSupabase()
      .from("media")
      .select(PUBLIC_MEDIA_COLUMNS_LEGACY)
      .eq("status", "approved")
      .in("id", valid),
  );
  const byId = new Map((data ?? []).map((row) => [row.id, publicMediaRow(row)]));
  return withSlideCounts(valid.flatMap((id) => byId.get(id) ?? []));
}

/**
 * "Kenangan hari ini": media approved pada tanggal yang sama di tahun-tahun
 * sebelumnya (zona waktu situs). Bagian opsional beranda.
 */
export async function getMemoriesToday(): Promise<MediaWithSlideCount[]> {
  if (!isSupabaseConfigured()) {
    const today = zonedParts(new Date());
    return withSlideCounts(
      DEMO_MEDIA.filter((item) => {
        const taken = zonedParts(new Date(item.created_at));
        return (
          taken.month === today.month &&
          taken.day === today.day &&
          taken.year < today.year
        );
      }).slice(0, MEMORY_LIMIT),
    );
  }
  return optionalRead(
    "memories",
    async () => {
      const data = unwrap(
        "memories",
        await createPublicSupabase().rpc("media_on_this_day", {
          p_time_zone: SITE_TIME_ZONE,
          p_limit: MEMORY_LIMIT,
        }),
      );
      return withSlideCounts((data ?? []).map(publicMediaRow));
    },
    [],
  );
}

/** Komentar yang ditampilkan per pin: yang terbaru, disajikan kronologis. */
export async function getComments(
  mediaId: string,
): Promise<{ comments: PublicComment[]; total: number }> {
  if (!isSupabaseConfigured()) {
    const comments = DEMO_COMMENTS.filter((c) => c.media_id === mediaId);
    return { comments, total: comments.length };
  }
  if (!isUuid(mediaId)) return { comments: [], total: 0 };
  const sb = createPublicSupabase();
  const [rows, total] = await Promise.all([
    sb
      .from("comments")
      .select("id, author_name, content, created_at")
      .eq("media_id", mediaId)
      .order("created_at", { ascending: false })
      .limit(COMMENT_DISPLAY_LIMIT),
    sb
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("media_id", mediaId),
  ]);
  const newestFirst = unwrap("comments", rows) ?? [];
  return {
    comments: newestFirst.toReversed(),
    total: unwrapCount("comments-count", total),
  };
}
