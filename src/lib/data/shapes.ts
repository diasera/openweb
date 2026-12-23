import type {
  AlbumRow,
  BlogPostRow,
  CommentRow,
  EventRow,
  MediaRow,
  MediaType,
  MemberRow,
  MessageRow,
  NotificationRow,
} from "@/lib/db/rows";
import type { MediaAspectFilter } from "@/lib/media/filter";
import type { MediaSlide, MediaWithSlideCount } from "@/lib/media/slides";
import type { MusicLibraryTrack } from "@/lib/music/types";
import type { ReactionCounts } from "@/lib/reactions";
import type { MediaSeoContext } from "@/lib/seo/media";

/**
 * Bentuk data yang boleh sampai ke pengunjung. Tiap daftar kolom dipakai
 * kuerinya sekaligus menjadi tipenya, jadi keduanya tidak bisa berbeda dan
 * kolom pribadi (alamat IP, perangkat, id pembuat) tidak pernah ikut.
 */

// ---- Pin --------------------------------------------------------------------

export const PUBLIC_MEDIA_COLUMNS = [
  "id",
  "type",
  "title",
  "category",
  "url",
  "mime_type",
  "caption",
  "uploader_name",
  "status",
  "is_pinned",
  "allow_comments",
  "source",
  "width",
  "height",
  "created_at",
  "album_id",
] as const satisfies readonly (keyof MediaRow)[];
export type PublicMedia = Pick<MediaRow, (typeof PUBLIC_MEDIA_COLUMNS)[number]>;

export interface PublicMediaListOptions {
  limit?: number;
  offset?: number;
  /** Batasi ke satu album (halaman album). */
  albumId?: string;
  /** Hanya Pin sorotan (beranda). */
  pinnedOnly?: boolean;
  /** Jumlah slide untuk penanda di kartu; matikan untuk daftar tanpa kartu. */
  slideCounts?: boolean;
}

export interface GalleryQuery {
  limit: number;
  offset: number;
  type?: MediaType;
  category?: string;
  query?: string;
  aspect: MediaAspectFilter;
}

export interface GalleryPage {
  items: MediaWithSlideCount[];
  total: number;
  photoTotal: number;
  videoTotal: number;
  hasAnyVideos: boolean;
}

/** Pin untuk sitemap: tanggal perubahan isinya dan konteks judul albumnya. */
export type SitemapMedia = PublicMedia & { updated_at: string; seo: MediaSeoContext };

/** Pin tetangga untuk digeser: cukup untuk sebutan dan foto pertamanya. */
export type PinCard = Pick<
  PublicMedia,
  "id" | "type" | "title" | "caption" | "category" | "uploader_name" | "created_at"
> & { slides: MediaSlide[]; seo: MediaSeoContext };

export const PUBLIC_COMMENT_COLUMNS = [
  "id",
  "author_name",
  "content",
  "created_at",
] as const satisfies readonly (keyof CommentRow)[];
export type PublicComment = Pick<CommentRow, (typeof PUBLIC_COMMENT_COLUMNS)[number]>;

/** `available: false` = reaksi tidak bisa dibaca, jadi tombolnya tidak ditampilkan. */
export interface ContentReactions {
  available: boolean;
  demo: boolean;
  counts: ReactionCounts;
}

// ---- Album dan agenda ---------------------------------------------------------

export const PUBLIC_ALBUM_COLUMNS = [
  "id",
  "slug",
  "previous_slugs",
  "title",
  "description",
  "event_id",
  "created_at",
  "updated_at",
] as const satisfies readonly (keyof AlbumRow)[];
export type PublicAlbum = Pick<AlbumRow, (typeof PUBLIC_ALBUM_COLUMNS)[number]>;

export const ALBUM_CARD_COLUMNS = [
  "id",
  "slug",
  "title",
  "description",
  "event_id",
  "created_at",
  "updated_at",
] as const satisfies readonly (keyof AlbumRow)[];
/** Kartu album: jumlah Pin yang tampil dan sampul dari Pin terbarunya. */
export type AlbumSummary = Pick<AlbumRow, (typeof ALBUM_CARD_COLUMNS)[number]> & {
  media_count: number;
  cover_url: string | null;
  cover_type: MediaType | null;
  latest_media_at: string | null;
};

/** Album sebuah Pin beserta konteks judulnya (nama album dan nomor urut di dalamnya). */
export interface PinAlbum {
  album: PublicAlbum | null;
  seo: MediaSeoContext;
}

export interface EventAlbumLink {
  event_id: string;
  slug: string;
  title: string;
}

export const PUBLIC_EVENT_COLUMNS = [
  "id",
  "title",
  "description",
  "location",
  "url",
  "starts_at",
  "ends_at",
  "is_published",
  "created_at",
  "updated_at",
] as const satisfies readonly (keyof EventRow)[];
export type PublicEvent = Pick<EventRow, (typeof PUBLIC_EVENT_COLUMNS)[number]>;

// ---- Artikel --------------------------------------------------------------------

export const PUBLIC_POST_COLUMNS = [
  "id",
  "title",
  "slug",
  "excerpt",
  "category",
  "tags",
  "content_html",
  "content_text",
  "reading_minutes",
  "cover_image_url",
  "status",
  "author_name",
  "published_at",
  "created_at",
  "updated_at",
] as const satisfies readonly (keyof BlogPostRow)[];
export type PublicPost = Pick<BlogPostRow, (typeof PUBLIC_POST_COLUMNS)[number]>;

/** Kartu artikel di daftar, tanpa menarik isinya. */
export const POST_CARD_COLUMNS = [
  "id",
  "title",
  "slug",
  "excerpt",
  "category",
  "cover_image_url",
  "published_at",
  "updated_at",
  "author_name",
  "reading_minutes",
] as const satisfies readonly (keyof BlogPostRow)[];
export type PublicPostCard = Pick<BlogPostRow, (typeof POST_CARD_COLUMNS)[number]>;

export const SITEMAP_POST_COLUMNS = [
  "slug",
  "updated_at",
  "published_at",
  "cover_image_url",
] as const satisfies readonly (keyof BlogPostRow)[];
export type SitemapPost = Pick<BlogPostRow, (typeof SITEMAP_POST_COLUMNS)[number]>;

export interface PostFilter {
  category?: string;
  tag?: string;
}

// ---- Pesan, pengumuman, musik, pencarian ------------------------------------------

export const PUBLIC_MESSAGE_COLUMNS = [
  "id",
  "content",
  "likes",
  "created_at",
] as const satisfies readonly (keyof MessageRow)[];
export type PublicMessage = Pick<MessageRow, (typeof PUBLIC_MESSAGE_COLUMNS)[number]>;

export interface PublicMessageListOptions {
  limit?: number;
  pinnedOnly?: boolean;
}

export const PUBLIC_NOTIFICATION_COLUMNS = [
  "id",
  "title",
  "body",
  "url",
  "created_at",
] as const satisfies readonly (keyof NotificationRow)[];
export type PublicNotification = Pick<
  NotificationRow,
  (typeof PUBLIC_NOTIFICATION_COLUMNS)[number]
>;

export interface MusicLibrary {
  tracks: MusicLibraryTrack[];
  /** Lagu baru boleh diunggah saat membuat Pin. */
  acceptsUploads: boolean;
}

/** Tag anggota pada Pin yang sudah tayang. */
export type MemberTagPair = { member_id: string; media_id: string };

/** Satu temuan pencarian sebelum diberi alamat halamannya. */
export interface SearchHit {
  kind: "media" | "blog" | "member" | "album" | "event";
  id: string;
  title: string;
  subtitle: string | null;
  slug: string | null;
}

export type { MemberRow };
