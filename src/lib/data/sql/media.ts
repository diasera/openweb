import { type RawBuilder, sql, type SqlBool } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import { readDb } from "@/lib/db";
import { countRows } from "@/lib/db/count";
import type { MediaAspectFilter } from "@/lib/media/filter";
import { composeMediaSlides, type MediaSlide, type MediaWithSlideCount } from "@/lib/media/slides";
import { isUuid } from "@/lib/utils/id";
import { pick } from "@/lib/utils/pick";
import { SITE_TIME_ZONE } from "@/lib/utils/time";
import {
  type GalleryPage,
  type GalleryQuery,
  type PinCard,
  PUBLIC_COMMENT_COLUMNS,
  PUBLIC_MEDIA_COLUMNS,
  type PublicComment,
  type PublicMedia,
  type PublicMediaListOptions,
  type SitemapMedia,
} from "../shapes";
import { ALBUM_POSITION, albumContext, SLIDE_COLUMNS } from "./fragments";

/** Pin yang urutannya disimpan; yang lebih lama tidak punya tetangga geser. */
const PIN_ORDER_LIMIT = 10_000;
const MEMORY_LIMIT = 12;
const COMMENT_LIMIT = 100;

/** Sorotan dulu, lalu yang terbaru. */
const HIGHLIGHT_ORDER = sql`media.is_pinned desc, media.created_at desc, media.id desc`;

/** Sampul dihitung sebagai satu. */
const SLIDE_COUNT = sql<number>`1 + (
  select count(*) from media_slides where media_slides.media_id = media.id
)`;

const ASPECTS: Record<Exclude<MediaAspectFilter, "all">, RawBuilder<SqlBool>> = {
  portrait: sql`media.width > 0 and media.height > media.width * 1.06`,
  landscape: sql`media.height > 0 and media.width > media.height * 1.06`,
  carousel: sql`exists (select 1 from media_slides where media_slides.media_id = media.id)`,
};

export async function getMediaById(id: string): Promise<PublicMedia | null> {
  if (!isUuid(id)) return null;
  const media = await readDb()
    .selectFrom("media")
    .select(PUBLIC_MEDIA_COLUMNS)
    .where("id", "=", id)
    .where("status", "=", "approved")
    .executeTakeFirst();
  return media ?? null;
}

export async function getMediaSlides(
  media: Pick<PublicMedia, keyof MediaSlide>,
): Promise<MediaSlide[]> {
  const slides = await readDb()
    .selectFrom("media_slides")
    .select(SLIDE_COLUMNS)
    .where("media_id", "=", media.id)
    .execute();
  return composeMediaSlides(media, slides);
}

export function getApprovedMediaCount(albumId?: string): Promise<number> {
  const media = readDb().selectFrom("media").where("status", "=", "approved");
  return countRows(albumId ? media.where("album_id", "=", albumId) : media);
}

/** Kategori yang paling baru dipakai lebih dulu; dirapikan pemanggilnya. */
export async function getApprovedMediaCategories(): Promise<string[]> {
  const rows = await readDb()
    .selectFrom("media")
    .select("category")
    .where("status", "=", "approved")
    .where("category", "is not", null)
    .groupBy("category")
    .orderBy((eb) => eb.fn.max("created_at"), "desc")
    .$narrowType<{ category: string }>()
    .execute();
  return rows.map((row) => row.category);
}

export function getApprovedMedia({
  limit = 60,
  offset = 0,
  albumId,
  pinnedOnly = false,
  slideCounts = true,
}: PublicMediaListOptions = {}): Promise<MediaWithSlideCount[]> {
  let query = readDb()
    .selectFrom("media")
    .select(PUBLIC_MEDIA_COLUMNS)
    .$if(slideCounts, (select) => select.select(SLIDE_COUNT.as("slide_count")))
    .where("status", "=", "approved");
  if (pinnedOnly) query = query.where("is_pinned", "=", true);
  if (albumId) query = query.where("album_id", "=", albumId);
  return query.orderBy(HIGHLIGHT_ORDER).limit(limit).offset(offset).execute();
}

/**
 * Satu halaman galeri. Penyaringan berlaku untuk seluruh koleksi sebelum
 * dibagi per halaman, dan daftar serta hitungannya berasal dari satu potret.
 */
export function getApprovedMediaPage(gallery: GalleryQuery): Promise<GalleryPage> {
  const { limit, offset, type, category, query: words, aspect } = gallery;
  const db = readDb();
  let matched = db
    .selectFrom("media")
    .select([...PUBLIC_MEDIA_COLUMNS])
    .where("status", "=", "approved");
  if (type) matched = matched.where("type", "=", type);
  if (category) matched = matched.where(sql<SqlBool>`lower(category) = lower(${category})`);
  if (aspect !== "all") matched = matched.where(ASPECTS[aspect]);
  if (words) {
    matched = matched.where(
      sql<SqlBool>`strpos(lower(
        coalesce(title, '') || ' ' || coalesce(caption, '') || ' ' ||
        coalesce(category, '') || ' ' || coalesce(uploader_name, '')
      ), lower(${words})) > 0`,
    );
  }

  return db
    .with("matched", () => matched)
    .selectNoFrom((eb) => [
      jsonArrayFrom(
        eb
          .selectFrom("matched as media")
          .selectAll()
          .select(SLIDE_COUNT.as("slide_count"))
          .orderBy(HIGHLIGHT_ORDER)
          .limit(limit)
          .offset(offset),
      ).as("items"),
      sql<number>`(select count(*) from matched)`.as("total"),
      sql<number>`(select count(*) from matched where type = 'photo')`.as("photoTotal"),
      sql<number>`(select count(*) from matched where type = 'video')`.as("videoTotal"),
      sql<boolean>`exists (select 1 from media where status = 'approved' and type = 'video')`.as(
        "hasAnyVideos",
      ),
    ])
    .executeTakeFirstOrThrow();
}

/** Seluruh Pin untuk sitemap, beserta nomor urutnya di album. */
export async function getSitemapMedia(limit: number): Promise<SitemapMedia[]> {
  const rows = await readDb()
    .with("numbered", (db) =>
      db
        .selectFrom("media")
        .select([...PUBLIC_MEDIA_COLUMNS, "updated_at"])
        .select(
          sql<number>`row_number() over (partition by album_id order by created_at, id)`.as(
            "position",
          ),
        )
        .where("status", "=", "approved"),
    )
    .selectFrom("numbered as media")
    .leftJoin("albums", "albums.id", "media.album_id")
    .selectAll("media")
    .select("albums.title as album_title")
    .orderBy(HIGHLIGHT_ORDER)
    .limit(limit)
    .execute();
  return rows.map(({ album_title, position, ...media }) => ({
    ...media,
    seo: albumContext(album_title, position),
  }));
}

/** Pin pada tanggal yang sama di tahun-tahun sebelumnya, menurut zona waktu situs. */
export function getMemoriesToday(): Promise<MediaWithSlideCount[]> {
  const taken = sql`(created_at at time zone ${SITE_TIME_ZONE})`;
  const today = sql`(now() at time zone ${SITE_TIME_ZONE})`;
  return readDb()
    .selectFrom("media")
    .select(PUBLIC_MEDIA_COLUMNS)
    .select(SLIDE_COUNT.as("slide_count"))
    .where("status", "=", "approved")
    .where(sql<SqlBool>`to_char(${taken}, 'MM-DD') = to_char(${today}, 'MM-DD')`)
    .where(sql<SqlBool>`date_part('year', ${taken}) < date_part('year', ${today})`)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(MEMORY_LIMIT)
    .execute();
}

/** Komentar terbaru sebuah Pin, disajikan kronologis. */
export async function getComments(
  mediaId: string,
): Promise<{ comments: PublicComment[]; total: number }> {
  if (!isUuid(mediaId)) return { comments: [], total: 0 };
  const newestFirst = await readDb()
    .selectFrom("comments")
    .select(PUBLIC_COMMENT_COLUMNS)
    .select((eb) => eb.fn.countAll<number>().over().as("total"))
    .where("media_id", "=", mediaId)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(COMMENT_LIMIT)
    .execute();
  return {
    comments: newestFirst.map((row) => pick(row, PUBLIC_COMMENT_COLUMNS)).toReversed(),
    total: newestFirst[0]?.total ?? 0,
  };
}

/** Bahan urutan geser antar-Pin; penyusunannya di `orderPins`. */
export function getPinOrderRows() {
  return readDb()
    .selectFrom("media")
    .select(["id", "album_id", "is_pinned", "created_at"])
    .where("status", "=", "approved")
    .orderBy("created_at", "desc")
    .limit(PIN_ORDER_LIMIT)
    .execute();
}

export async function getPinCards(ids: readonly string[]): Promise<PinCard[]> {
  if (ids.length === 0) return [];
  const rows = await readDb()
    .selectFrom("media")
    .leftJoin("albums", "albums.id", "media.album_id")
    .select([
      "media.id",
      "media.type",
      "media.title",
      "media.caption",
      "media.category",
      "media.uploader_name",
      "media.created_at",
      "media.url",
      "media.mime_type",
      "media.width",
      "media.height",
      "albums.title as album_title",
      ALBUM_POSITION.as("position"),
    ])
    .select((eb) =>
      jsonArrayFrom(
        eb
          .selectFrom("media_slides")
          .select(SLIDE_COLUMNS)
          .whereRef("media_slides.media_id", "=", "media.id"),
      ).as("slides"),
    )
    .where("media.id", "in", ids)
    .where("media.status", "=", "approved")
    .execute();
  return rows.map(({ album_title, position, slides, ...media }) => ({
    ...media,
    slides: composeMediaSlides(media, slides),
    seo: albumContext(album_title, position),
  }));
}
