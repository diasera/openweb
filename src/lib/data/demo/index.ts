import { EVENT_DEFAULT_DURATION_MS } from "@/lib/agenda/status";
import type { MemberRow, SiteSettingsRow } from "@/lib/db/rows";
import { matchesMediaAspect, matchesMediaQuery } from "@/lib/media/filter";
import type { PinOrderRow } from "@/lib/media/pin-order";
import { composeMediaSlides, type MediaSlide, type MediaWithSlideCount } from "@/lib/media/slides";
import {
  blogActivityItem,
  mediaActivityItem,
  type MemberActivityItem,
  newestActivity,
} from "@/lib/members/activity";
import { blogMentionValues, mediaMentionValues } from "@/lib/members/mention-values";
import { textMentionsMember } from "@/lib/members/name-match";
import type { PinMusic, PublicMusicTrack } from "@/lib/music/types";
import type { ReactionTargetKind } from "@/lib/reactions";
import { albumPositions } from "@/lib/seo/media";
import { pick } from "@/lib/utils/pick";
import { zonedParts } from "@/lib/utils/time";
import {
  ALBUM_CARD_COLUMNS,
  type AlbumSummary,
  type ContentReactions,
  type EventAlbumLink,
  type GalleryPage,
  type GalleryQuery,
  type MemberTagPair,
  type MusicLibrary,
  type PinAlbum,
  type PinCard,
  POST_CARD_COLUMNS,
  type PostFilter,
  type PublicAlbum,
  type PublicComment,
  type PublicEvent,
  type PublicMedia,
  type PublicMediaListOptions,
  type PublicMessage,
  type PublicMessageListOptions,
  type PublicNotification,
  type PublicPost,
  type PublicPostCard,
  type SearchHit,
  type SitemapMedia,
  type SitemapPost,
} from "../shapes";
import {
  DEMO_ALBUMS,
  DEMO_COMMENTS,
  DEMO_EVENTS,
  DEMO_MEDIA,
  DEMO_MEDIA_SLIDES,
  DEMO_MEMBERS,
  DEMO_MESSAGES,
  DEMO_NOTIFICATIONS,
  DEMO_POSTS,
  DEMO_SETTINGS,
} from "./content";

/**
 * Bacaan publik mode demo: menjawab dari contoh di memori dengan aturan yang
 * sama seperti databasenya, supaya template langsung hidup sebelum dipasangi
 * database.
 */

const MEMORY_LIMIT = 12;

const newest = (a: { created_at: string }, b: { created_at: string }) =>
  Date.parse(b.created_at) - Date.parse(a.created_at);
const sameText = (a: string | null | undefined, b: string) =>
  a?.toLocaleLowerCase() === b.toLocaleLowerCase();

export const getSettings = async (): Promise<SiteSettingsRow | null> => DEMO_SETTINGS;

// ---- Anggota ----------------------------------------------------------------------

export const getMembers = async (limit?: number): Promise<MemberRow[]> =>
  DEMO_MEMBERS.slice(0, limit);

export const getMemberCount = async (): Promise<number> => DEMO_MEMBERS.length;

export const getMemberByProfileKey = async (key: string): Promise<MemberRow | null> =>
  DEMO_MEMBERS.find((member) => member.slug === key || member.id === key) ?? null;

/** Contoh tidak punya tag anggota; nama di teksnya yang dicocokkan. */
export async function getMemberActivity({ name }: MemberRow): Promise<MemberActivityItem[]> {
  return newestActivity([
    ...DEMO_MEDIA.filter((item) => textMentionsMember(name, mediaMentionValues(item))).map(
      mediaActivityItem,
    ),
    ...DEMO_POSTS.filter((post) => textMentionsMember(name, blogMentionValues(post))).map(
      blogActivityItem,
    ),
  ]);
}

const mentionedIn = (values: unknown[]): MemberRow[] =>
  DEMO_MEMBERS.filter((member) => textMentionsMember(member.name, values));

export const getMentionedMembersForMedia = async (media: PublicMedia): Promise<MemberRow[]> =>
  mentionedIn(mediaMentionValues(media));

export const getMentionedMembersForPost = async (post: PublicPost): Promise<MemberRow[]> =>
  mentionedIn(blogMentionValues(post));

/** `null` = tanpa indeks tag; Kilas Balik mencocokkan nama. */
export const getMediaMemberTagPairs = async (): Promise<MemberTagPair[] | null> => null;

// ---- Pin --------------------------------------------------------------------------

const slidesOf = (media: Pick<PublicMedia, keyof MediaSlide>): MediaSlide[] =>
  composeMediaSlides(
    media,
    DEMO_MEDIA_SLIDES.filter((slide) => slide.media_id === media.id),
  );

const withSlideCount = (media: PublicMedia): MediaWithSlideCount => ({
  ...media,
  slide_count: slidesOf(media).length,
});

export const getMediaById = async (id: string): Promise<PublicMedia | null> =>
  DEMO_MEDIA.find((item) => item.id === id) ?? null;

export const getMediaSlides = async (
  media: Pick<PublicMedia, keyof MediaSlide>,
): Promise<MediaSlide[]> => slidesOf(media);

export const getApprovedMediaCount = async (albumId?: string): Promise<number> =>
  DEMO_MEDIA.filter((item) => !albumId || item.album_id === albumId).length;

export const getApprovedMediaCategories = async (): Promise<string[]> =>
  DEMO_MEDIA.flatMap((item) => item.category ?? []);

export async function getApprovedMedia({
  limit = 60,
  offset = 0,
  albumId,
  pinnedOnly = false,
  slideCounts = true,
}: PublicMediaListOptions = {}): Promise<MediaWithSlideCount[]> {
  const media = DEMO_MEDIA.filter(
    (item) => (!pinnedOnly || item.is_pinned) && (!albumId || item.album_id === albumId),
  ).slice(offset, offset + limit);
  return slideCounts ? media.map(withSlideCount) : media;
}

/** Urutan dan hitungannya mengikuti halaman galeri dari database. */
export function filterMediaCollection(
  collection: readonly MediaWithSlideCount[],
  { limit, offset, type, category, query, aspect }: GalleryQuery,
): GalleryPage {
  const approved = collection.filter((item) => item.status === "approved");
  const matched = approved
    .filter(
      (item) =>
        (!type || item.type === type) &&
        (!category || sameText(item.category, category)) &&
        matchesMediaQuery(item, query) &&
        matchesMediaAspect(item, aspect),
    )
    .toSorted(
      (a, b) =>
        Number(b.is_pinned) - Number(a.is_pinned) || newest(a, b) || b.id.localeCompare(a.id),
    );
  const videoTotal = matched.filter((item) => item.type === "video").length;
  return {
    items: matched.slice(offset, offset + limit),
    total: matched.length,
    photoTotal: matched.length - videoTotal,
    videoTotal,
    hasAnyVideos: approved.some((item) => item.type === "video"),
  };
}

export const getApprovedMediaPage = async (gallery: GalleryQuery): Promise<GalleryPage> =>
  filterMediaCollection(DEMO_MEDIA.map(withSlideCount), gallery);

export async function getMemoriesToday(): Promise<MediaWithSlideCount[]> {
  const today = zonedParts(new Date());
  return DEMO_MEDIA.filter((item) => {
    const taken = zonedParts(new Date(item.created_at));
    return taken.month === today.month && taken.day === today.day && taken.year < today.year;
  })
    .slice(0, MEMORY_LIMIT)
    .map(withSlideCount);
}

export async function getComments(
  mediaId: string,
): Promise<{ comments: PublicComment[]; total: number }> {
  const comments = DEMO_COMMENTS.filter((comment) => comment.media_id === mediaId);
  return { comments, total: comments.length };
}

/** Hitungan contoh yang tetap sama untuk konten yang sama. */
export async function getContentReactions(
  _kind: ReactionTargetKind,
  targetId: string,
): Promise<ContentReactions> {
  let hash = 0;
  for (let i = 0; i < targetId.length; i += 1) {
    hash = (hash * 31 + targetId.charCodeAt(i)) % 997;
  }
  return {
    available: true,
    demo: true,
    counts: {
      heart: 3 + (hash % 7),
      fire: 1 + ((hash >> 2) % 5),
      clap: (hash >> 4) % 4,
      laugh: (hash >> 5) % 3,
      wow: 1 + ((hash >> 3) % 3),
    },
  };
}

export const getPinOrderRows = async (): Promise<PinOrderRow[]> => DEMO_MEDIA;

export const getPinCards = async (ids: readonly string[]): Promise<PinCard[]> =>
  DEMO_MEDIA.filter((item) => ids.includes(item.id)).map((item) => ({
    ...item,
    slides: slidesOf(item),
    seo: pinAlbum(item.album_id, item.id).seo,
  }));

export const getSitemapMedia = async (limit: number): Promise<SitemapMedia[]> =>
  DEMO_MEDIA.slice(0, limit).map((item) => ({
    ...item,
    updated_at: item.created_at,
    seo: pinAlbum(item.album_id, item.id).seo,
  }));

// ---- Album dan agenda ---------------------------------------------------------------

const mediaInAlbum = (albumId: string) =>
  DEMO_MEDIA.filter((item) => item.album_id === albumId).toSorted(newest);

function pinAlbum(albumId: string | null, mediaId: string): PinAlbum {
  const album = DEMO_ALBUMS.find((item) => item.id === albumId);
  if (!album) return { album: null, seo: {} };
  const position = albumPositions(mediaInAlbum(album.id)).get(mediaId) ?? null;
  return { album, seo: { albumTitle: album.title, albumPosition: position } };
}

export const getPinAlbum = async (albumId: string | null, mediaId: string): Promise<PinAlbum> =>
  pinAlbum(albumId, mediaId);

export async function getAlbumSummaries(): Promise<AlbumSummary[]> {
  return DEMO_ALBUMS.map((album) => {
    const media = mediaInAlbum(album.id);
    const cover = media[0];
    return {
      ...pick(album, ALBUM_CARD_COLUMNS),
      media_count: media.length,
      cover_url: cover?.url || null,
      cover_type: cover?.type ?? null,
      latest_media_at: cover?.created_at ?? null,
    };
  });
}

export const getAlbumBySlug = async (slug: string): Promise<PublicAlbum | null> =>
  DEMO_ALBUMS.find((album) => album.slug === slug) ?? null;

export const getAlbumForEvent = async (eventId: string): Promise<PublicAlbum | null> =>
  DEMO_ALBUMS.find((album) => album.event_id === eventId) ?? null;

export const getEventAlbumLinks = async (): Promise<EventAlbumLink[]> =>
  DEMO_ALBUMS.flatMap(({ event_id, slug, title }) => (event_id ? [{ event_id, slug, title }] : []));

const endOf = (event: PublicEvent) =>
  event.ends_at
    ? Date.parse(event.ends_at)
    : Date.parse(event.starts_at) + EVENT_DEFAULT_DURATION_MS;
const startOf = (event: PublicEvent) => Date.parse(event.starts_at);

export const getUpcomingEvents = async (limit: number): Promise<PublicEvent[]> =>
  DEMO_EVENTS.filter((event) => endOf(event) >= Date.now())
    .toSorted((a, b) => startOf(a) - startOf(b))
    .slice(0, limit);

export const getPastEvents = async (limit: number): Promise<PublicEvent[]> =>
  DEMO_EVENTS.filter((event) => endOf(event) < Date.now())
    .toSorted((a, b) => startOf(b) - startOf(a))
    .slice(0, limit);

export const getPublishedEventCount = async (): Promise<number> => DEMO_EVENTS.length;

export const getEventById = async (id: string): Promise<PublicEvent | null> =>
  DEMO_EVENTS.find((event) => event.id === id) ?? null;

// ---- Artikel ------------------------------------------------------------------------

const filteredPosts = ({ category, tag }: PostFilter = {}) =>
  DEMO_POSTS.filter(
    (post) =>
      (!category || sameText(post.category, category)) &&
      (!tag || post.tags?.some((item) => sameText(item, tag))),
  );

export const getPublishedPostCount = async (filter?: PostFilter): Promise<number> =>
  filteredPosts(filter).length;

export const getPublishedPostCategories = async (): Promise<string[]> =>
  DEMO_POSTS.flatMap((post) => post.category ?? []);

export const getPublishedPosts = async (
  limit: number,
  offset: number,
  filter?: PostFilter,
): Promise<PublicPostCard[]> =>
  filteredPosts(filter)
    .slice(offset, offset + limit)
    .map((post) => pick(post, POST_CARD_COLUMNS));

export const getPublishedPostsForSitemap = async (limit: number): Promise<SitemapPost[]> =>
  DEMO_POSTS.slice(0, limit);

export const getPostBySlug = async (slug: string): Promise<PublicPost | null> =>
  DEMO_POSTS.find((post) => post.slug === slug) ?? null;

// ---- Pesan, pengumuman, musik ---------------------------------------------------------

export const getPublicMessages = async ({
  limit = 60,
  pinnedOnly = false,
}: PublicMessageListOptions = {}): Promise<PublicMessage[]> =>
  DEMO_MESSAGES.filter((message) => !pinnedOnly || message.is_pinned)
    .toSorted((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || newest(a, b))
    .slice(0, limit);

export const getPublicMessageCount = async (): Promise<number> => DEMO_MESSAGES.length;

export const getNotifications = async (limit: number): Promise<PublicNotification[]> =>
  DEMO_NOTIFICATIONS.slice(0, limit);

export async function getLatestAnnouncement(
  windowHours: number,
): Promise<PublicNotification | null> {
  const latest = DEMO_NOTIFICATIONS[0];
  const cutoff = Date.now() - windowHours * 3_600_000;
  return latest && Date.parse(latest.created_at) >= cutoff ? latest : null;
}

export const getPublicMusicTracks = async (): Promise<PublicMusicTrack[]> => [];

export const getMusicLibrary = async (): Promise<MusicLibrary> => ({
  tracks: [],
  acceptsUploads: false,
});

export const getPinMusic = async (): Promise<PinMusic | null> => null;

// ---- Pencarian ------------------------------------------------------------------------

export async function searchSite(words: string, limit: number): Promise<SearchHit[]> {
  const needle = words.toLowerCase();
  const find = <Item,>(
    items: readonly Item[],
    texts: (item: Item) => Array<string | null>,
    toHit: (item: Item) => SearchHit,
  ) =>
    items
      .filter((item) => texts(item).some((text) => text?.toLowerCase().includes(needle)))
      .slice(0, limit)
      .map(toHit);

  return [
    ...find(
      DEMO_MEMBERS,
      (member) => [member.name, member.position, member.nim],
      ({ id, name, position, slug }) => ({ kind: "member", id, title: name, subtitle: position, slug }),
    ),
    ...find(
      DEMO_MEDIA,
      (media) => [media.title, media.caption, media.category, media.uploader_name],
      ({ id, title, category }) => ({ kind: "media", id, title: title || "Media", subtitle: category, slug: null }),
    ),
    ...find(
      DEMO_POSTS,
      (post) => [post.title, post.excerpt, post.content_text],
      ({ id, title, category, slug }) => ({ kind: "blog", id, title, subtitle: category, slug }),
    ),
    ...find(
      DEMO_ALBUMS,
      (album) => [album.title, album.description],
      ({ id, title, description, slug }) => ({ kind: "album", id, title, subtitle: description, slug }),
    ),
    ...find(
      DEMO_EVENTS,
      (event) => [event.title, event.location, event.description],
      ({ id, title, location }) => ({ kind: "event", id, title, subtitle: location, slug: null }),
    ),
  ];
}
