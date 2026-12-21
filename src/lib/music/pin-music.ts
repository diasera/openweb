import { matchesSearchText } from "@/lib/utils/search-text";

/** Batas atas titik mulai (1 jam) agar nilai liar tidak tersimpan. */
export const PIN_MUSIC_MAX_START_SECONDS = 3600;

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

/**
 * Lagu Pin yang tidak ada di playlist situs ikut antre di belakang playlist
 * selama diputar, tanpa duplikat, sehingga kontrol kapsul atas tetap sama.
 */
export function mergeGuestTracks<Track extends { id: string }>(
  playlist: readonly Track[],
  guests: readonly Track[],
): Track[] {
  const seen = new Set(playlist.map((track) => track.id));
  const merged = [...playlist];
  for (const guest of guests) {
    if (seen.has(guest.id)) continue;
    seen.add(guest.id);
    merged.push(guest);
  }
  return merged;
}

/** Kolom cari pustaka musik: judul atau artis. */
export function filterMusicByQuery<Track extends { title: string; artist: string | null }>(
  tracks: readonly Track[],
  query: string,
): Track[] {
  return tracks.filter((track) => matchesSearchText([track.title, track.artist], query));
}
