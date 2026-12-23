// Dibuat oleh `npm run db:types` dari folder database/. Jangan diubah dengan tangan.
import type { ColumnType, Generated } from "kysely";
import type { ReactionKey } from "@/lib/reactions";
import type {
  AppTabSlot,
  ContentLabels,
  DeviceInfo,
  FeaturePermissions,
  SiteType,
  SocialLinks,
  ThemeTokens,
} from "./column-types";

/** Kolom jsonb: dibaca sebagai objek, ditulis sebagai teks JSON. */
type Json<Value, Written = string> = ColumnType<Value, Written, Written>;

export type AdminRole = "owner" | "admin";
export type MediaSource = "public" | "admin";
export type MediaStatus = "pending" | "approved" | "rejected";
export type MediaType = "photo" | "video";
export type PostStatus = "draft" | "published" | "archived";

export interface AdminsTable {
  avatar_url: string | null;
  created_at: Generated<string>;
  id: Generated<string>;
  is_active: Generated<boolean>;
  last_login_at: string | null;
  name: string;
  password_hash: string;
  permissions: Json<FeaturePermissions, string | undefined>;
  role: Generated<AdminRole>;
  session_version: Generated<number>;
  username: string;
}

export interface AlbumsTable {
  created_at: Generated<string>;
  created_by: string | null;
  description: string | null;
  event_id: string | null;
  id: Generated<string>;
  previous_slugs: Generated<string[]>;
  slug: string;
  title: string;
  updated_at: Generated<string>;
}

export interface BannedIpsTable {
  created_at: Generated<string>;
  created_by: string | null;
  id: Generated<string>;
  ip_address: string;
  reason: string | null;
}

export interface BlogPostsTable {
  author_id: string | null;
  author_name: string | null;
  category: string | null;
  content_html: Generated<string>;
  content_json: Json<unknown, string | null | undefined>;
  content_text: Generated<string>;
  cover_image_url: string | null;
  created_at: Generated<string>;
  excerpt: string | null;
  id: Generated<string>;
  previous_slugs: Generated<string[]>;
  published_at: string | null;
  reading_minutes: Generated<number>;
  slug: string;
  status: Generated<PostStatus>;
  tags: string[] | null;
  title: string;
  updated_at: Generated<string>;
}

export interface CommentsTable {
  author_name: string | null;
  content: string;
  created_at: Generated<string>;
  device: Json<DeviceInfo | null, string | null | undefined>;
  id: Generated<string>;
  ip_address: string | null;
  media_id: string;
  user_agent: string | null;
}

export interface ContentReactionsTable {
  blog_post_id: string | null;
  created_at: Generated<string>;
  emoji: ReactionKey;
  id: Generated<string>;
  media_id: string | null;
  visitor_id: string;
}

export interface EventsTable {
  created_at: Generated<string>;
  created_by: string | null;
  description: string | null;
  ends_at: string | null;
  id: Generated<string>;
  is_published: Generated<boolean>;
  location: string | null;
  starts_at: string;
  title: string;
  updated_at: Generated<string>;
  url: string | null;
}

export interface MediaTable {
  album_id: string | null;
  allow_comments: Generated<boolean>;
  caption: string | null;
  category: string | null;
  created_at: Generated<string>;
  height: number | null;
  id: Generated<string>;
  ip_address: string | null;
  is_pinned: Generated<boolean>;
  mime_type: string | null;
  music_start_seconds: Generated<number>;
  music_track_id: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  source: Generated<MediaSource>;
  status: Generated<MediaStatus>;
  title: string | null;
  type: MediaType;
  updated_at: Generated<string>;
  uploader_name: string | null;
  url: string;
  width: number | null;
}

export interface MediaSlidesTable {
  created_at: Generated<string>;
  height: number | null;
  id: Generated<string>;
  media_id: string;
  mime_type: string | null;
  position: number;
  type: MediaType;
  url: string;
  width: number | null;
}

export interface MemberMentionsTable {
  blog_post_id: string | null;
  created_at: Generated<string>;
  id: Generated<string>;
  media_id: string | null;
  member_id: string;
}

export interface MembersTable {
  bio: string | null;
  created_at: Generated<string>;
  id: Generated<string>;
  is_pengurus: Generated<boolean>;
  name: string;
  nim: string | null;
  photo_url: string | null;
  position: string | null;
  previous_slugs: Generated<string[]>;
  slug: string;
  sort_order: Generated<number>;
  updated_at: Generated<string>;
}

export interface MessageLikesTable {
  created_at: Generated<string>;
  message_id: string;
  visitor_id: string;
}

export interface MessagesTable {
  content: string;
  created_at: Generated<string>;
  device: Json<DeviceInfo | null, string | null | undefined>;
  id: Generated<string>;
  ip_address: string | null;
  is_pinned: Generated<boolean>;
  is_read: Generated<boolean>;
  likes: Generated<number>;
  user_agent: string | null;
}

export interface MusicTracksTable {
  artist: string | null;
  audio_url: string;
  content_hash: string | null;
  created_at: Generated<string>;
  created_by: string | null;
  duration_seconds: number | null;
  id: Generated<string>;
  in_playlist: Generated<boolean>;
  is_active: Generated<boolean>;
  mime_type: string | null;
  pending_media_id: string | null;
  sort_order: Generated<number>;
  storage_path: string;
  title: string;
  updated_at: Generated<string>;
}

export interface NotificationsTable {
  body: string | null;
  created_at: Generated<string>;
  created_by: string | null;
  id: Generated<string>;
  title: string;
  url: string | null;
}

export interface PushSubscriptionsTable {
  auth: string;
  created_at: Generated<string>;
  endpoint: string;
  id: Generated<string>;
  p256dh: string;
  user_agent: string | null;
  visitor_id: string;
}

export interface RateLimitsTable {
  key_hash: string;
  request_count: Generated<number>;
  reset_at: string;
  scope: string;
  updated_at: Generated<string>;
}

export interface SiteSettingsTable {
  bing_site_verification: string | null;
  contact_address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  content_labels: Json<ContentLabels, string | undefined>;
  description: string | null;
  favicon_url: string | null;
  footer_text: string | null;
  google_adsense_auto_ads: Generated<boolean>;
  google_adsense_client_id: string | null;
  google_analytics_id: string | null;
  google_site_verification: string | null;
  hero_badge: string | null;
  hero_image_height: number | null;
  hero_image_url: string | null;
  hero_image_width: number | null;
  hero_show_title: Generated<boolean>;
  hero_subtitle: string | null;
  hero_title: string | null;
  id: Generated<number>;
  locale: Generated<string>;
  logo_url: string | null;
  misi: string[] | null;
  nav_tab: Generated<AppTabSlot>;
  seo_image_url: string | null;
  seo_indexing_enabled: Generated<boolean>;
  site_alternate_name: string | null;
  site_name: Generated<string>;
  site_type: Generated<SiteType>;
  site_url: string | null;
  social: Json<SocialLinks | null, string | null | undefined>;
  tagline: string | null;
  theme: Json<ThemeTokens | null, string | null | undefined>;
  updated_at: Generated<string>;
  visi: string | null;
}

export interface VisitorsTable {
  device: Json<DeviceInfo | null, string | null | undefined>;
  first_seen_at: Generated<string>;
  id: Generated<string>;
  ip_address: string | null;
  last_seen_at: Generated<string>;
  notifications_enabled: Generated<boolean>;
  user_agent: string | null;
  visit_count: Generated<number>;
  visitor_id: string;
}

/** Seluruh tabel, dipakai sebagai parameter `Kysely<DatabaseSchema>`. */
export interface DatabaseSchema {
  admins: AdminsTable;
  albums: AlbumsTable;
  banned_ips: BannedIpsTable;
  blog_posts: BlogPostsTable;
  comments: CommentsTable;
  content_reactions: ContentReactionsTable;
  events: EventsTable;
  media: MediaTable;
  media_slides: MediaSlidesTable;
  member_mentions: MemberMentionsTable;
  members: MembersTable;
  message_likes: MessageLikesTable;
  messages: MessagesTable;
  music_tracks: MusicTracksTable;
  notifications: NotificationsTable;
  push_subscriptions: PushSubscriptionsTable;
  rate_limits: RateLimitsTable;
  site_settings: SiteSettingsTable;
  visitors: VisitorsTable;
}
