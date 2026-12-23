import { readDb } from "@/lib/db";
import {
  type PinMusic,
  PUBLIC_MUSIC_TRACK_LIMIT,
  type PublicMusicTrack,
} from "@/lib/music/types";
import { isUuid } from "@/lib/utils/id";
import type { MusicLibrary } from "../shapes";
import { TRACK_COLUMNS } from "./fragments";

/** Playlist latar situs; lagu khusus Pin tidak ikut. */
export function getPublicMusicTracks(): Promise<PublicMusicTrack[]> {
  return readDb()
    .selectFrom("music_tracks")
    .select(TRACK_COLUMNS)
    .where("is_active", "=", true)
    .where("in_playlist", "=", true)
    .orderBy("sort_order")
    .orderBy("created_at")
    .limit(PUBLIC_MUSIC_TRACK_LIMIT)
    .execute();
}

/** Seluruh lagu aktif untuk pemilih musik Pin, dengan sidik berkasnya. */
export async function getMusicLibrary(): Promise<MusicLibrary> {
  const tracks = await readDb()
    .selectFrom("music_tracks")
    .select([...TRACK_COLUMNS, "music_tracks.content_hash"])
    .where("is_active", "=", true)
    .orderBy("title")
    .orderBy("id")
    .limit(PUBLIC_MUSIC_TRACK_LIMIT)
    .execute();
  return { tracks, acceptsUploads: true };
}

/** Lagu sebuah Pin; yang disembunyikan admin tidak ikut terbaca. */
export async function getPinMusic(mediaId: string): Promise<PinMusic | null> {
  if (!isUuid(mediaId)) return null;
  const row = await readDb()
    .selectFrom("media")
    .innerJoin("music_tracks", "music_tracks.id", "media.music_track_id")
    .select([...TRACK_COLUMNS, "media.music_start_seconds"])
    .where("media.id", "=", mediaId)
    .where("media.status", "=", "approved")
    .where("music_tracks.is_active", "=", true)
    .executeTakeFirst();
  if (!row) return null;
  const { music_start_seconds: startSeconds, ...track } = row;
  return { track, startSeconds };
}
