import { sql } from "kysely";
import { readDb } from "@/lib/db";
import { isUuid } from "@/lib/utils/id";
import {
  ALBUM_CARD_COLUMNS,
  type AlbumSummary,
  type EventAlbumLink,
  type PinAlbum,
  PUBLIC_ALBUM_COLUMNS,
  type PublicAlbum,
} from "../shapes";
import { ALBUM_POSITION, albumContext } from "./fragments";

/** Album yang paling baru terisi lebih dulu. */
export function getAlbumSummaries(): Promise<AlbumSummary[]> {
  return readDb()
    .selectFrom("albums")
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom("media")
          .select(["url", "type", "created_at"])
          .whereRef("media.album_id", "=", "albums.id")
          .where("media.status", "=", "approved")
          .orderBy("media.created_at", "desc")
          .orderBy("media.id", "desc")
          .limit(1)
          .as("cover"),
      (join) => join.onTrue(),
    )
    .select(ALBUM_CARD_COLUMNS.map((column) => `albums.${column}` as const))
    .select([
      "cover.url as cover_url",
      "cover.type as cover_type",
      "cover.created_at as latest_media_at",
      sql<number>`(
        select count(*) from media where media.album_id = albums.id and media.status = 'approved'
      )`.as("media_count"),
    ])
    .orderBy(sql`coalesce(cover.created_at, albums.created_at) desc, albums.id`)
    .execute();
}

/** Slug kanonis lebih dulu, lalu slug lama; halaman mengalihkan ke alamat barunya. */
export async function getAlbumBySlug(slug: string): Promise<PublicAlbum | null> {
  const album = await readDb()
    .selectFrom("albums")
    .select(PUBLIC_ALBUM_COLUMNS)
    .where((eb) => eb.or([eb("slug", "=", slug), eb(eb.val(slug), "=", eb.fn.any("previous_slugs"))]))
    .orderBy((eb) => eb("slug", "=", slug), "desc")
    .orderBy("created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return album ?? null;
}

export async function getPinAlbum(albumId: string | null, mediaId: string): Promise<PinAlbum> {
  if (!albumId) return { album: null, seo: {} };
  const row = await readDb()
    .selectFrom("media")
    .innerJoin("albums", "albums.id", "media.album_id")
    .select(PUBLIC_ALBUM_COLUMNS.map((column) => `albums.${column}` as const))
    .select(ALBUM_POSITION.as("position"))
    .where("media.id", "=", mediaId)
    .where("media.status", "=", "approved")
    .executeTakeFirst();
  if (!row) return { album: null, seo: {} };
  const { position, ...album } = row;
  return { album, seo: albumContext(album.title, position) };
}

/** Album terbaru milik satu acara. */
export async function getAlbumForEvent(eventId: string): Promise<PublicAlbum | null> {
  if (!isUuid(eventId)) return null;
  const album = await readDb()
    .selectFrom("albums")
    .select(PUBLIC_ALBUM_COLUMNS)
    .where("event_id", "=", eventId)
    .orderBy("created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return album ?? null;
}

export function getEventAlbumLinks(): Promise<EventAlbumLink[]> {
  return readDb()
    .selectFrom("albums")
    .select(["event_id", "slug", "title"])
    .where("event_id", "is not", null)
    .orderBy("created_at", "desc")
    .$narrowType<{ event_id: string }>()
    .execute();
}
