import { cache } from "react";
import { GALLERY_PAGE_MAX, GALLERY_PAGE_SIZE } from "@/lib/media/filter";
import { MUSIC_LIBRARY_TAG } from "@/lib/music/types";
import { emptyReactionCounts } from "@/lib/reactions";
import { normalizeSiteSettings, normalizeStringList } from "@/lib/site-config";
import { DEMO_SETTINGS } from "./demo/content";
import { optionalRead } from "./read";
import type { GalleryPage, GalleryQuery, PostFilter } from "./shapes";
import { type PublicSource, read, stored } from "./source";

/**
 * Satu pintu bacaan untuk halaman publik: daftar lengkapnya beserta aturan
 * cache tiap bacaan. Dari mana datanya berasal hanya diatur source.ts.
 *
 *  - `cache` menyatukan panggilan yang sama dalam satu permintaan;
 *  - `stored` menyimpan hasilnya antar-permintaan sampai tag-nya disapu;
 *  - `optionalRead` untuk bagian yang boleh kosong tanpa menjatuhkan halaman.
 *    Kegagalannya tidak ikut tersimpan, jadi data terakhir yang baik tetap dipakai.
 */
export { hasDatabase } from "@/lib/db";
export { getPinNeighbors } from "./pins";
export { searchSiteContent, type SiteSearchResult } from "./search";
export type * from "./shapes";

const CATEGORY_LIMIT = 24;

// ---- Identitas situs ------------------------------------------------------------

const storedSettings = stored(read("getSettings"), "public-site-settings", {
  revalidate: 120,
  tags: ["settings"],
});

/**
 * Pengaturan dirapikan setelah cache dibaca: entri dari versi sebelumnya
 * bertahan lintas deploy dan belum mengenal kolom baru.
 */
export const getSettings = cache(async () =>
  normalizeSiteSettings((await storedSettings()) ?? DEMO_SETTINGS),
);

// ---- Anggota ----------------------------------------------------------------------

export const getMembers = read("getMembers");
export const getMemberCount = read("getMemberCount");
export const getMemberByProfileKey = cache(read("getMemberByProfileKey"));
export const getMediaMemberTagPairs = read("getMediaMemberTagPairs");

export const getMemberActivity: PublicSource["getMemberActivity"] = (member) =>
  optionalRead("member-activity", () => read("getMemberActivity")(member), []);

export const getMentionedMembersForMedia: PublicSource["getMentionedMembersForMedia"] = (media) =>
  optionalRead("pin-members", () => read("getMentionedMembersForMedia")(media), []);

export const getMentionedMembersForPost: PublicSource["getMentionedMembersForPost"] = (post) =>
  optionalRead("post-members", () => read("getMentionedMembersForPost")(post), []);

// ---- Pin --------------------------------------------------------------------------

export const getMediaById = cache(read("getMediaById"));
export const getMediaSlides = read("getMediaSlides");
export const getApprovedMedia = read("getApprovedMedia");
export const getApprovedMediaCount = read("getApprovedMediaCount");
export const getSitemapMedia = read("getSitemapMedia");
export const getComments = read("getComments");

export async function getApprovedMediaCategories(): Promise<string[]> {
  return normalizeStringList(await read("getApprovedMediaCategories")(), CATEGORY_LIMIT);
}

/** Satu halaman galeri; saringannya berlaku untuk seluruh koleksi. */
export function getApprovedMediaPage({
  limit = GALLERY_PAGE_SIZE,
  offset = 0,
  query,
  aspect = "all",
  ...filter
}: Partial<GalleryQuery> = {}): Promise<GalleryPage> {
  return read("getApprovedMediaPage")({
    ...filter,
    limit: Math.max(1, Math.min(limit, GALLERY_PAGE_MAX)),
    offset: Math.max(0, offset),
    query: query?.trim() || undefined,
    aspect,
  });
}

export const getMemoriesToday = () => optionalRead("memories", read("getMemoriesToday"), []);

export const getContentReactions: PublicSource["getContentReactions"] = (kind, id) =>
  optionalRead("content-reactions", () => read("getContentReactions")(kind, id), {
    available: false,
    demo: false,
    counts: emptyReactionCounts(),
  });

// ---- Album dan agenda ---------------------------------------------------------------

export const getAlbumSummaries = read("getAlbumSummaries");
export const getAlbumBySlug = cache(read("getAlbumBySlug"));
export const getAlbumForEvent = cache(read("getAlbumForEvent"));
export const getPinAlbum = cache(read("getPinAlbum"));
export const getEventAlbumLinks = read("getEventAlbumLinks");

export const getUpcomingEvents = read("getUpcomingEvents");
export const getPastEvents = read("getPastEvents");
export const getEventById = cache(read("getEventById"));
export const getPublishedEventCount = () =>
  optionalRead("events-count", read("getPublishedEventCount"), 0);

const storedNextEvent = stored(
  async () => (await read("getUpcomingEvents")(1))[0] ?? null,
  "public-next-event",
  { revalidate: 60, tags: ["events"] },
);

/** Acara terdekat untuk Kapsul Atas dan beranda. */
export const getNextEvent = cache(() => optionalRead("event-next", storedNextEvent, null));

// ---- Artikel ------------------------------------------------------------------------

export const getPublishedPosts = (limit: number, offset = 0, filter?: PostFilter) =>
  read("getPublishedPosts")(limit, offset, filter);
export const getPublishedPostCount = read("getPublishedPostCount");
export const getPublishedPostsForSitemap = read("getPublishedPostsForSitemap");
export const getPostBySlug = cache(read("getPostBySlug"));

export async function getPublishedPostCategories(): Promise<string[]> {
  return normalizeStringList(await read("getPublishedPostCategories")(), CATEGORY_LIMIT);
}

// ---- Pesan dan pengumuman -------------------------------------------------------------

export const getPublicMessages = read("getPublicMessages");
export const getPublicMessageCount = () =>
  optionalRead("messages-count", read("getPublicMessageCount"), 0);
export const getNotifications = (limit = 30) => read("getNotifications")(limit);

const storedAnnouncement = stored(read("getLatestAnnouncement"), "public-latest-announcement", {
  revalidate: 60,
  tags: ["notifications"],
});

/** Pengumuman dalam 72 jam terakhir untuk aktivitas langsung Kapsul Atas. */
export const getLatestAnnouncement = cache((windowHours = 72) =>
  optionalRead("latest-announcement", () => storedAnnouncement(windowHours), null),
);

// ---- Musik ----------------------------------------------------------------------------

/** Playlist latar; melempar galat bila tidak bisa dibaca. */
export const getPlaylist = stored(read("getPublicMusicTracks"), "public-music-tracks", {
  revalidate: 30,
  tags: ["music"],
});

/** Playlist latar yang dimuat bersama halaman agar ketukan pertama langsung berbunyi. */
export const getPublicMusicTracks = () => optionalRead("playlist", getPlaylist, []);

/** Pustaka untuk pemilih lagu Buat Pin dan Edit postingan. */
export const getMusicLibrary = stored(read("getMusicLibrary"), "public-music-library:uploads", {
  revalidate: 30,
  tags: ["music", MUSIC_LIBRARY_TAG],
});

export const getPinMusic: PublicSource["getPinMusic"] = (mediaId) =>
  optionalRead("pin-music", () => read("getPinMusic")(mediaId), null);
