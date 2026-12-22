import { matchesSearchText } from "@/lib/utils/search-text";
import type { PinMusic } from "./types";

/** Batas atas titik mulai (1 jam) agar nilai liar tidak tersimpan. */
export const PIN_MUSIC_MAX_START_SECONDS = 3600;

/** Panjang maksimal judul dan nama artis lagu. */
export const MUSIC_TEXT_MAX = 120;

/** Sisa minimal sebelum lagu habis supaya titik mulai masih terdengar. */
const MIN_TAIL_SECONDS = 5;

/** Titik mulai kanonis: detik utuh, tidak negatif, dan masih di dalam lagu. */
export function clampMusicStart(seconds: number, durationSeconds: number | null): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  let max = PIN_MUSIC_MAX_START_SECONDS;
  if (durationSeconds && durationSeconds > 0) {
    max = Math.min(max, Math.max(0, Math.floor(durationSeconds) - MIN_TAIL_SECONDS));
  }
  return Math.min(Math.floor(seconds), max);
}

/** Kolom cari pustaka musik: judul atau artis. */
export function filterMusicByQuery<Track extends { title: string; artist: string | null }>(
  tracks: readonly Track[],
  query: string,
): Track[] {
  return tracks.filter((track) => matchesSearchText([track.title, track.artist], query));
}

/** Judul awal dari nama berkas: "01 - lagu_kita.mp3" -> "01 - lagu kita". */
export function musicTitleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim().slice(0, MUSIC_TEXT_MAX);
}

/** Lagu pustaka yang berkasnya sama persis; lagu lama tanpa sidik dilewati. */
export function findTrackByContentHash<Track extends { content_hash: string | null }>(
  library: readonly Track[],
  contentHash: string | null,
): Track | null {
  if (!contentHash) return null;
  return library.find((track) => track.content_hash === contentHash) ?? null;
}

/**
 * Bagian musik pada kiriman Buat Pin: rujukan ke lagu pustaka, atau tiket
 * beserta metadata bila lagunya baru diunggah.
 */
export function pinMusicPayload(music: PinMusic | null, uploadTicket: string | null) {
  if (!music) return {};
  if (!music.upload) {
    return { music: { track_id: music.track.id, start_seconds: music.startSeconds } };
  }
  return {
    music_upload: {
      ticket: uploadTicket,
      // Judul boleh dikosongkan di form; nama berkas menjadi cadangannya.
      title: music.track.title.trim() || musicTitleFromFileName(music.upload.file.name) || "Lagu",
      artist: music.track.artist?.trim() ?? "",
      duration_seconds: music.track.duration_seconds,
      content_hash: music.upload.contentHash,
      start_seconds: music.startSeconds,
    },
  };
}
