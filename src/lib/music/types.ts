import type { MusicTrackRow } from "@/lib/types/database";

/** Menahan payload root layout tetap kecil walau playlist admin terus tumbuh. */
export const PUBLIC_MUSIC_TRACK_LIMIT = 200;

/** Tag cache pustaka pemilih musik Pin; ikut tersapu juga oleh tag "music". */
export const MUSIC_LIBRARY_TAG = "music-library";

/** Kolom playlist yang aman dikirim ke browser dan Media Session. */
export type PublicMusicTrack = Pick<
  MusicTrackRow,
  | "id"
  | "title"
  | "artist"
  | "audio_url"
  | "mime_type"
  | "duration_seconds"
  | "sort_order"
>;

/** Lagu pustaka untuk pemilih musik Pin, dengan sidik berkas pencegah unggahan ganda. */
export type MusicLibraryTrack = PublicMusicTrack & { content_hash: string | null };

/** Berkas lagu pilihan pengunjung yang baru diunggah saat pinnya dikirim. */
export type PinMusicUpload = {
  file: File;
  contentHash: string | null;
};

/** Lagu yang dipasang pada Pin beserta titik mulainya. */
export type PinMusic = {
  track: PublicMusicTrack;
  startSeconds: number;
  /** Terisi = lagu baru; `track` hanya draf dengan URL pratinjau lokal. */
  upload?: PinMusicUpload;
};
