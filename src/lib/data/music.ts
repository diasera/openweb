import "server-only";
import { unstable_cache } from "next/cache";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import {
  readPublicMusicLibrary,
  readPublicPlaylist,
  type MusicLibrary,
} from "@/lib/music/query";
import {
  MUSIC_LIBRARY_TAG,
  type PinMusic,
  type PublicMusicTrack,
} from "@/lib/music/types";
import { isUuid } from "@/lib/utils/id";

/** Playlist kecil dipraisi di root agar tap pertama tetap punya user activation browser seluler. */
export const getPublicMusicTracks = unstable_cache(
  async (): Promise<PublicMusicTrack[]> => {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await readPublicPlaylist(createPublicSupabase());
    return error ? [] : data ?? [];
  },
  ["public-music-tracks"],
  { revalidate: 30, tags: ["music"] },
);

/** Pustaka musik untuk pemilih lagu Buat Pin dan Edit postingan. */
export const getMusicLibrary = unstable_cache(
  async (): Promise<MusicLibrary> => {
    if (!isSupabaseConfigured()) return { tracks: [], acceptsUploads: false };
    return readPublicMusicLibrary(createPublicSupabase());
  },
  // Kunci baru: cache versi sebelumnya masih berbentuk daftar lagu saja.
  ["public-music-library", "uploads"],
  { revalidate: 30, tags: ["music", MUSIC_LIBRARY_TAG] },
);

/**
 * Musik sebuah Pin yang sudah tayang. Dibaca terpisah dari kolom kartu media
 * agar instalasi yang belum menjalankan schema.sql terbaru tetap normal; lagu
 * yang disembunyikan admin tidak terbaca publik (RLS) sehingga ikut hilang.
 */
export async function getPinMusic(mediaId: string): Promise<PinMusic | null> {
  if (!isSupabaseConfigured() || !isUuid(mediaId)) return null;
  const sb = createPublicSupabase();
  const { data: media, error } = await sb
    .from("media")
    .select("music_track_id, music_start_seconds")
    .eq("id", mediaId)
    .eq("status", "approved")
    .maybeSingle();
  if (error || !media?.music_track_id) return null;
  const { data: track } = await sb
    .from("music_tracks")
    .select("id, title, artist, audio_url, mime_type, duration_seconds, sort_order")
    .eq("id", media.music_track_id)
    .maybeSingle();
  return track ? { track, startSeconds: media.music_start_seconds ?? 0 } : null;
}
