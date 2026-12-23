import { sql } from "kysely";
import type { MediaSeoContext } from "@/lib/seo/media";

/** Item carousel sebuah Pin selain sampulnya. */
export const SLIDE_COLUMNS = [
  "media_slides.id",
  "media_slides.type",
  "media_slides.url",
  "media_slides.mime_type",
  "media_slides.width",
  "media_slides.height",
  "media_slides.position",
] as const;

/** Lagu secukupnya untuk pemutar. */
export const TRACK_COLUMNS = [
  "music_tracks.id",
  "music_tracks.title",
  "music_tracks.artist",
  "music_tracks.audio_url",
  "music_tracks.mime_type",
  "music_tracks.duration_seconds",
  "music_tracks.sort_order",
] as const;

/** Nomor urut sebuah Pin di albumnya, dihitung dari yang paling awal diunggah. */
export const ALBUM_POSITION = sql<number>`(
  select count(*) from media as peer
  where peer.album_id = media.album_id and peer.status = 'approved'
    and (peer.created_at, peer.id) <= (media.created_at, media.id)
)`;

/** Konteks judul Pin; kosong untuk Pin tanpa album. */
export const albumContext = (title: string | null, position: number): MediaSeoContext =>
  title === null ? {} : { albumTitle: title, albumPosition: position };
