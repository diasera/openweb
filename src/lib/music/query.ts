import type { SupabaseClient } from "@supabase/supabase-js";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import type { Database } from "@/lib/types/database";
import { PUBLIC_MUSIC_TRACK_LIMIT, type PublicMusicTrack } from "./types";

const PUBLIC_MUSIC_TRACK_COLUMNS =
  "id, title, artist, audio_url, mime_type, duration_seconds, sort_order" as const;

type MusicReadResult = {
  data: PublicMusicTrack[] | null;
  error: { code?: string | null; message?: string | null } | null;
};

function activeTracks(client: SupabaseClient<Database>) {
  return client
    .from("music_tracks")
    .select(PUBLIC_MUSIC_TRACK_COLUMNS)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(PUBLIC_MUSIC_TRACK_LIMIT);
}

/**
 * Kontrak playlist latar yang sama untuk preload server dan refresh browser.
 * Lagu khusus Pin (`in_playlist = false`) tidak ikut; sebelum schema.sql
 * terbaru dijalankan, kolom itu belum ada dan seluruh lagu aktif dipakai.
 */
export async function readPublicPlaylist(
  client: SupabaseClient<Database>,
): Promise<MusicReadResult> {
  const playlist = await activeTracks(client).eq("in_playlist", true);
  if (playlist.error && isSchemaOutdatedError(playlist.error)) {
    return activeTracks(client);
  }
  return playlist;
}

/**
 * Pustaka musik untuk pemilih lagu Pin: semua lagu aktif, termasuk yang tidak
 * masuk playlist. Kosong sebelum schema.sql terbaru, sehingga pemilih tidak
 * tampil selagi kolom musik di `media` belum ada.
 */
export async function readPublicMusicLibrary(
  client: SupabaseClient<Database>,
): Promise<PublicMusicTrack[]> {
  const { data, error } = await client
    .from("music_tracks")
    .select(`${PUBLIC_MUSIC_TRACK_COLUMNS}, in_playlist`)
    .eq("is_active", true)
    .order("title", { ascending: true })
    .limit(PUBLIC_MUSIC_TRACK_LIMIT);
  if (error) return [];
  // `in_playlist` hanya penanda kesiapan skema; tidak ikut dikirim ke peramban.
  return (data ?? []).map((track) => ({
    id: track.id,
    title: track.title,
    artist: track.artist,
    audio_url: track.audio_url,
    mime_type: track.mime_type,
    duration_seconds: track.duration_seconds,
    sort_order: track.sort_order,
  }));
}
