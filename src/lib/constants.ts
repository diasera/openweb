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
  ADMIN_MANAGED_PATHS,
  ASSIGNABLE_FEATURES,
  MEDIA_ADMIN_SECTIONS,
  adminBlogEditorHref,
  adminFeatureHref,
  adminFilterHref,
  adminMediaEditHref,
  adminSettingsHref,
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
  music: "music", // audio playlist Kapsul Atas & musik Pin
  musicInbox: "music-inbox", // PRIVAT: lagu kiriman menunggu pinnya disetujui
  members: "members", // foto profil anggota
  blog: "blog", // gambar artikel
  site: "site", // hero, logo, favicon
} as const;

/**
 * Batas upload satu sumber untuk picker, policy signed upload, pesan error,
 * `file_size_limit` bucket di database/definitions/30_storage.sql (dicek
 * `npm run test:unit`), `bodySizeLimit` Server Action di next.config.ts (dicek
 * `npm run check:media-formats`), dan batas Share Target di public/sw.js
 * (dicek `npm run check:share-target`).
 * Bawaannya 50 MB = Global file size limit Supabase Free, sehingga file yang
 * lebih besar ditolak sebelum diunggah, bukan gagal di tengah jalan. Di paket
 * Pro/self-hosted, naikkan angka ini bersama tiga tempat di atas.
 */
export const UPLOAD_LIMITS = {
  imageMaxBytes: 50 * 1024 * 1024, // 50 MB
  videoMaxBytes: 50 * 1024 * 1024, // 50 MB
  audioMaxBytes: 50 * 1024 * 1024, // 50 MB
  /** Lagu yang diunggah saat membuat pin; kecil agar kuota unduhan awet. */
  pinAudioMaxBytes: 10 * 1024 * 1024, // 10 MB
  /** Batas dimensi metadata foto/video, dipakai sama oleh browser dan API. */
  mediaMaxDimension: 20_000,
  /**
   * Item per pin carousel (sampul + slide). Sinkron dengan batas posisi
   * `media_slides` di database (dicek `npm run test:unit`).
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

/** Label ukuran yang sama untuk batas dan berkas, mis. "50 MB" atau "3,2 MB". */
export function formatMegabytes(bytes: number): string {
  const megabytes = Math.max(0.1, Math.round((bytes / (1024 * 1024)) * 10) / 10);
  return `${megabytes.toLocaleString("id-ID")} MB`;
}

/**
 * Masa simpan data teknis (IP, browser/perangkat). Dipakai fungsi SQL
 * apply_data_retention dan dijelaskan apa adanya di halaman Privasi.
 */
export const DATA_RETENTION_DAYS = 180;

/** Picker menerima sumber luas; normalizer membuat file storage yang portabel. */
export const IMAGE_UPLOAD_ACCEPT = IMAGE_SOURCE_ACCEPT;
export const MEDIA_UPLOAD_ACCEPT = MEDIA_SOURCE_ACCEPT;
export const AUDIO_UPLOAD_ACCEPT = AUDIO_SOURCE_ACCEPT;

export const PHOTO_EDITOR_HELP =
  "Editor tersedia untuk foto statis. Format HEIC/HEIF dinormalisasi otomatis; animasi dan video tidak diratakan diam-diam.";

export const PIN_AUDIO_UPLOAD_HELP =
  "Unggah hanya lagu yang boleh kamu bagikan, maksimal " +
  `${formatMegabytes(UPLOAD_LIMITS.pinAudioMaxBytes)}. ` +
  "Setelah pin disetujui, lagu ini masuk pustaka dan bisa dipakai pin lain.";

export const AUDIO_UPLOAD_HELP =
  "MP3, M4A/AAC, Ogg/Opus, WebM, FLAC, dan WAV. File terproteksi DRM (M4P) tidak dapat diproses.";
