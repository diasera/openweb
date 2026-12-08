/**
 * Konstanta bersama seluruh aplikasi. Definisikan SEKALI di sini lalu pakai
 * ulang (menu profil admin, guard izin, editor admin, dsb) — pola sarang laba-laba.
 */

import {
  AUDIO_SOURCE_ACCEPT,
  AUDIO_STORAGE_MIME_TYPES,
  IMAGE_SOURCE_ACCEPT,
  IMAGE_STORAGE_MIME_TYPES,
  MEDIA_SOURCE_ACCEPT,
  VIDEO_STORAGE_MIME_TYPES,
  type MediaFormatKind,
} from "@/lib/media-formats/registry";

export {
  ADMIN_AUTH_PATHS,
  ADMIN_FEATURE_META,
  ADMIN_FEATURES,
  ADMIN_LEGACY_PATHS,
  ADMIN_MANAGED_PATHS,
  ASSIGNABLE_FEATURES,
  MEDIA_ADMIN_SECTIONS,
  adminBlogEditorHref,
  adminFeatureHref,
  adminFilterHref,
  adminMediaEditHref,
  getAdminRouteNavigation,
  isAdminAuthRoute,
  isAdminProfileRoute,
  type AdminFeature,
  type AdminRouteNavigation,
} from "@/lib/navigation/admin-routes";

// Nama cookie
export const SESSION_COOKIE = "kelas_session"; // sesi owner/admin (signed, HttpOnly)
export const DEVICE_COOKIE = "kelas_device"; // perangkat admin tepercaya (signed, HttpOnly)
export const VISITOR_COOKIE = "kelas_visitor"; // id pengunjung anonim (tracking)

// Storage bucket Supabase
export const STORAGE_BUCKETS = {
  media: "media", // foto/video publik & admin
  mediaInbox: "media-inbox", // PRIVAT: direct upload menunggu verifikasi/moderasi
  music: "music", // audio playlist Kapsul Atas
  members: "members", // foto profil anggota
  blog: "blog", // gambar artikel
  site: "site", // hero, logo, favicon
} as const;

/**
 * Batas upload satu sumber untuk picker, policy signed upload, pesan error,
 * `file_size_limit` bucket di schema.sql, dan `bodySizeLimit` Server Action di
 * next.config.ts (keduanya dicek `npm run check:media-formats`).
 * Supabase Free membatasi SETIAP file maksimal 50 MB lewat Global file size
 * limit; angka di atas itu baru berlaku pada paket Pro/self-hosted.
 */
export const UPLOAD_LIMITS = {
  imageMaxBytes: 100 * 1024 * 1024, // 100 MB
  videoMaxBytes: 500 * 1024 * 1024, // 500 MB
  audioMaxBytes: 500 * 1024 * 1024, // 500 MB
  /** Batas dimensi metadata foto/video, dipakai sama oleh browser dan API. */
  mediaMaxDimension: 20_000,
  /**
   * Item per pin carousel (sampul + slide). Sinkron dengan batas posisi
   * `media_slides` di schema.sql (dicek `npm run check:schema`).
   */
  mediaPerPost: 10,
  imageMime: IMAGE_STORAGE_MIME_TYPES,
  videoMime: VIDEO_STORAGE_MIME_TYPES,
  audioMime: AUDIO_STORAGE_MIME_TYPES,
} as const;

/** Batas byte per jenis media; dipakai normalizer browser dan policy server. */
export function uploadMaxBytes(kind: MediaFormatKind): number {
  if (kind === "video") return UPLOAD_LIMITS.videoMaxBytes;
  if (kind === "audio") return UPLOAD_LIMITS.audioMaxBytes;
  return UPLOAD_LIMITS.imageMaxBytes;
}

/** Label batas yang sama di setiap pesan validasi, mis. "100 MB". */
export function formatUploadLimit(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

/**
 * Masa simpan data teknis (IP, browser/perangkat). Dipakai fungsi SQL
 * apply_data_retention dan dijelaskan apa adanya di halaman Privasi.
 */
export const DATA_RETENTION_DAYS = 180;

/**
 * Koleksi Tersimpan milik perangkat: total item yang diingat browser dan
 * jumlah id per permintaan /api/tersimpan (URL tetap pendek). Klien memecah
 * koleksi besar menjadi beberapa permintaan agar tidak ada item terlewat.
 */
export const SAVED_ITEM_LIMITS = {
  maxItems: 300,
  idsPerRequest: 60,
} as const;

/** Picker menerima sumber luas; normalizer membuat file storage yang portabel. */
export const IMAGE_UPLOAD_ACCEPT = IMAGE_SOURCE_ACCEPT;
export const MEDIA_UPLOAD_ACCEPT = MEDIA_SOURCE_ACCEPT;
export const AUDIO_UPLOAD_ACCEPT = AUDIO_SOURCE_ACCEPT;

export const PHOTO_EDITOR_HELP =
  "Editor tersedia untuk foto statis. Format HEIC/HEIF dinormalisasi otomatis; animasi dan video tidak diratakan diam-diam.";

export const AUDIO_UPLOAD_HELP =
  "MP3, M4A/AAC, Ogg/Opus, WebM, FLAC, dan WAV. File terproteksi DRM (M4P) tidak dapat diproses.";
