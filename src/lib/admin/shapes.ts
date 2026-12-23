import type {
  AdminAccount,
  AlbumRow,
  BannedIpRow,
  BlogPostRow,
  CommentRow,
  DeviceInfo,
  EventRow,
  MediaRow,
  MediaStatus,
  MemberRow,
  MessageRow,
  PostStatus,
  VisitorRow,
} from "@/lib/db/rows";
import type { MediaSlide, StoredMediaSource } from "@/lib/media/slides";
import type { PinMusic } from "@/lib/music/types";
import type { Paged } from "./paging";

/**
 * Bentuk data panel kelola. Alamat IP hanya ada di daftar yang menampilkannya
 * (pesan dan pengunjung); kartu Pin dan komentar cukup tahu ada atau tidaknya
 * lewat `has_ip`, karena pemblokirannya dikerjakan server.
 */

/** Kolom akun yang boleh dibaca di luar pemeriksaan sandi. */
export const ADMIN_ACCOUNT_COLUMNS = [
  "id",
  "name",
  "username",
  "role",
  "permissions",
  "avatar_url",
  "is_active",
  "last_login_at",
  "session_version",
  "created_at",
] as const satisfies readonly (keyof AdminAccount)[];

// ---- Pin --------------------------------------------------------------------

export type MediaFilter = "all" | MediaStatus;

type AdminTaggedMember = Pick<MemberRow, "id" | "name">;

/** `awaitingReview` = lagu kiriman baru yang masuk pustaka bila Pin-nya disetujui. */
type AdminPinMusic = PinMusic & { awaitingReview: boolean };

/**
 * Kartu moderasi: seluruh item carousel (sampul dan slide) memakai alamat yang
 * bisa dibuka, juga saat berkasnya masih di inbox privat.
 */
export type AdminMediaItem = Omit<MediaRow, "ip_address"> & {
  slides: MediaSlide[];
  has_ip: boolean;
  tagged_members: AdminTaggedMember[];
  music: AdminPinMusic | null;
};

/** Data halaman "Edit postingan": detail Pin dan seluruh itemnya berurutan. */
export type AdminEditableMedia = Pick<
  MediaRow,
  | "id"
  | "title"
  | "caption"
  | "category"
  | "uploader_name"
  | "allow_comments"
  | "album_id"
  | "is_pinned"
  | "status"
  | "source"
  | "created_at"
> & {
  items: StoredMediaSource[];
  member_ids: string[];
  music: AdminPinMusic | null;
};

export type AdminComment = Omit<CommentRow, "ip_address" | "user_agent"> & {
  has_ip: boolean;
  media: Pick<MediaRow, "id" | "title" | "type" | "status" | "url"> | null;
};

export type AdminAlbum = AlbumRow & { media_count: number; event_title: string | null };
export type AlbumOption = Pick<AlbumRow, "id" | "title">;

// ---- Agenda, artikel, pesan ---------------------------------------------------

export interface AdminEventPage {
  result: Paged<EventRow>;
  /** Waktu acuan status (mendatang/berlangsung/selesai) saat data dibaca. */
  fetchedAt: number;
}
export type EventOption = Pick<EventRow, "id" | "title" | "starts_at">;

export type BlogFilter = "all" | PostStatus;

/** Baris daftar artikel, tanpa menarik isinya. */
export const ADMIN_POST_COLUMNS = [
  "id",
  "title",
  "slug",
  "excerpt",
  "category",
  "cover_image_url",
  "status",
  "author_name",
  "published_at",
  "updated_at",
] as const satisfies readonly (keyof BlogPostRow)[];
export type AdminPostListItem = Pick<BlogPostRow, (typeof ADMIN_POST_COLUMNS)[number]>;

/** Filter kotak pesan; satu daftar untuk tab dan validasi URL. */
export const MESSAGE_FILTERS = ["all", "unread", "pinned"] as const;
export type MessageFilter = (typeof MESSAGE_FILTERS)[number];

export const ADMIN_MESSAGE_COLUMNS = [
  "id",
  "content",
  "ip_address",
  "device",
  "likes",
  "is_read",
  "is_pinned",
  "created_at",
] as const satisfies readonly (keyof MessageRow)[];
export type AdminMessageRow = Pick<MessageRow, (typeof ADMIN_MESSAGE_COLUMNS)[number]>;

// ---- Pengunjung ---------------------------------------------------------------

export type VisitorFilter = "all" | "bell" | "banned";

export function parseVisitorFilter(raw?: string): VisitorFilter {
  return raw === "bell" || raw === "banned" ? raw : "all";
}

export type AdminVisitorRow = Omit<VisitorRow, "visitor_id" | "user_agent"> & {
  is_banned: boolean;
};

export interface AdminBannedIpRow extends BannedIpRow {
  device: DeviceInfo | null;
  visit_count: number | null;
  last_seen_at: string | null;
}

/** `devices` = perangkat yang terhubung ke kanal Web Push. */
export type VisitorCounts = Record<VisitorFilter | "devices", number>;

/** Tautan cepat untuk komposer notifikasi. */
export interface QuickNotificationTarget {
  kind: "blog" | "event" | "album";
  title: string;
  body: string;
  url: string;
}

// ---- Dasbor ---------------------------------------------------------------------

export interface AdminStats {
  mediaPending: number;
  mediaApproved: number;
  mediaTotal: number;
  members: number;
  messagesUnread: number;
  messagesTotal: number;
  visitors: number;
  bellSubscribers: number;
  postsPublished: number;
  postsTotal: number;
  eventsUpcoming: number;
}

export type DashboardQueueItem = Pick<
  MediaRow,
  "id" | "type" | "url" | "title" | "caption" | "created_at"
>;

export type DashboardMessage = Pick<
  MessageRow,
  "id" | "content" | "created_at" | "is_read" | "is_pinned"
>;

export interface DashboardPushStatus {
  ready: boolean;
  devices: number;
}

export interface AdminDashboardData {
  stats: AdminStats;
  /** Kiriman menunggu moderasi; alamatnya sudah bisa dibuka. */
  queue: DashboardQueueItem[];
  messages: DashboardMessage[];
  push: DashboardPushStatus | null;
  /** Kunci unggahan sudah dipasang; `null` = bukan urusan akun ini. */
  uploadsReady: boolean | null;
}
