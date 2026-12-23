import type { Selectable } from "kysely";
import type {
  AdminsTable,
  AlbumsTable,
  BannedIpsTable,
  BlogPostsTable,
  CommentsTable,
  EventsTable,
  MediaSlidesTable,
  MediaTable,
  MembersTable,
  MessagesTable,
  MusicTracksTable,
  NotificationsTable,
  PushSubscriptionsTable,
  SiteSettingsTable,
  VisitorsTable,
} from "./schema.gen";

/**
 * Satu baris utuh tiap tabel, diturunkan dari skema database. Bentuk yang
 * boleh sampai ke pengunjung ada di src/lib/data/shapes.ts.
 */

/** Akun admin tanpa sandi: satu-satunya bentuk yang boleh keluar dari modul auth. */
export type AdminAccount = Omit<Selectable<AdminsTable>, "password_hash">;
export type AlbumRow = Selectable<AlbumsTable>;
export type BannedIpRow = Selectable<BannedIpsTable>;
export type BlogPostRow = Selectable<BlogPostsTable>;
export type CommentRow = Selectable<CommentsTable>;
export type EventRow = Selectable<EventsTable>;
/** Foto sampul sebuah Pin; item ke-2 dan seterusnya ada di `MediaSlideRow`. */
export type MediaRow = Selectable<MediaTable>;
export type MediaSlideRow = Selectable<MediaSlidesTable>;
export type MemberRow = Selectable<MembersTable>;
export type MessageRow = Selectable<MessagesTable>;
export type MusicTrackRow = Selectable<MusicTracksTable>;
export type NotificationRow = Selectable<NotificationsTable>;
export type PushSubscriptionRow = Selectable<PushSubscriptionsTable>;
export type SiteSettingsRow = Selectable<SiteSettingsTable>;
export type VisitorRow = Selectable<VisitorsTable>;

export type { AdminRole, MediaSource, MediaStatus, MediaType, PostStatus } from "./schema.gen";
export type * from "./column-types";
