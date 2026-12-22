import type { SupabaseClient } from "@supabase/supabase-js";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import type { Database } from "@/lib/types/database";
import {
  PUBLIC_MUSIC_TRACK_LIMIT,
  type MusicLibraryTrack,
  type PublicMusicTrack,
} from "./types";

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

export type MusicLibrary = {
  tracks: MusicLibraryTrack[];
  /** Skema siap menerima lagu baru yang diunggah saat membuat Pin. */
  acceptsUploads: boolean;
};

const EMPTY_LIBRARY: MusicLibrary = { tracks: [], acceptsUploads: false };

function libraryTracks<Columns extends string>(
  client: SupabaseClient<Database>,
  columns: Columns,
) {
  return client
    .from("music_tracks")
    .select(columns)
    .eq("is_active", true)
    .order("title", { ascending: true })
    .limit(PUBLIC_MUSIC_TRACK_LIMIT);
}

/**
 * Pustaka musik untuk pemilih lagu Pin: semua lagu aktif, termasuk yang tidak
 * masuk playlist. Bertahap mengikuti schema.sql yang sudah dijalankan: tanpa
 * `content_hash` pustaka tetap bisa dipilih tetapi belum menerima lagu baru,
 * dan tanpa `in_playlist` pemilih tidak tampil sama sekali.
 */
export async function readPublicMusicLibrary(
  client: SupabaseClient<Database>,
): Promise<MusicLibrary> {
  const latest = await libraryTracks(client, `${PUBLIC_MUSIC_TRACK_COLUMNS}, content_hash`);
  if (!latest.error) {
    return {
      tracks: latest.data.map((track) => ({ ...track, content_hash: track.content_hash ?? null })),
      acceptsUploads: true,
    };
  }
  if (!isSchemaOutdatedError(latest.error)) return EMPTY_LIBRARY;
  // `in_playlist` hanya penanda kesiapan skema; tidak ikut dikirim ke peramban.
  const older = await libraryTracks(client, `${PUBLIC_MUSIC_TRACK_COLUMNS}, in_playlist`);
  if (older.error) return EMPTY_LIBRARY;
  return {
    tracks: older.data.map((track) => ({
      id: track.id,
      title: track.title,
      artist: track.artist,
      audio_url: track.audio_url,
      mime_type: track.mime_type,
      duration_seconds: track.duration_seconds,
      sort_order: track.sort_order,
      content_hash: null,
    })),
    acceptsUploads: false,
  };
}
