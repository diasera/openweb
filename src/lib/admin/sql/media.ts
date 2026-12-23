import { sql } from "kysely";
import { jsonArrayFrom, jsonObjectFrom } from "kysely/helpers/postgres";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { SLIDE_COLUMNS, TRACK_COLUMNS } from "@/lib/data/sql/fragments";
import { writeDb } from "@/lib/db";
import { countWhere } from "@/lib/db/count";
import { composeMediaSlides } from "@/lib/media/slides";
import { readableMediaUrls } from "@/lib/media/files";
import { temporaryUrls } from "@/lib/storage";
import { isUuid } from "@/lib/utils/id";
import { type Paged, readPage } from "../paging";
import type {
  AdminAlbum,
  AdminComment,
  AdminEditableMedia,
  AdminMediaItem,
  AlbumOption,
  MediaFilter,
} from "../shapes";

const MEDIA_PAGE_SIZE = 48;
const COMMENTS_PAGE_SIZE = 30;
const ALBUM_OPTION_LIMIT = 100;

/** Pin lengkap dengan slide, tag, dan lagunya, termasuk yang belum disetujui. */
function detailedPins() {
  return writeDb()
    .selectFrom("media")
    .select([
      "media.id",
      "media.type",
      "media.title",
      "media.category",
      "media.url",
      "media.mime_type",
      "media.caption",
      "media.uploader_name",
      "media.status",
      "media.is_pinned",
      "media.allow_comments",
      "media.source",
      "media.width",
      "media.height",
      "media.reviewed_by",
      "media.reviewed_at",
      "media.created_at",
      "media.updated_at",
      "media.album_id",
      "media.music_track_id",
      "media.music_start_seconds",
      sql<boolean>`media.ip_address is not null`.as("has_ip"),
    ])
    .select((eb) => [
      jsonArrayFrom(
        eb
          .selectFrom("media_slides")
          .select(SLIDE_COLUMNS)
          .whereRef("media_slides.media_id", "=", "media.id"),
      ).as("slides"),
      jsonArrayFrom(
        eb
          .selectFrom("member_mentions")
          .innerJoin("members", "members.id", "member_mentions.member_id")
          .select(["members.id", "members.name"])
          .whereRef("member_mentions.media_id", "=", "media.id")
          .orderBy("members.sort_order")
          .orderBy("members.created_at"),
      ).as("tagged_members"),
      jsonObjectFrom(
        eb
          .selectFrom("music_tracks")
          .select([
            ...TRACK_COLUMNS,
            "music_tracks.storage_path",
            sql<boolean>`music_tracks.pending_media_id is not null`.as("awaiting_review"),
          ])
          .whereRef("music_tracks.id", "=", "media.music_track_id"),
      ).as("song"),
    ]);
}

type DetailedPin = Awaited<ReturnType<ReturnType<typeof detailedPins>["execute"]>>[number];

/**
 * Beri alamat yang bisa dibuka untuk berkas yang masih di inbox privat, sekali
 * jalan untuk seluruh halaman.
 */
async function withReadableUrls(pins: readonly DetailedPin[]): Promise<AdminMediaItem[]> {
  const composed = pins.map((pin) => ({ ...pin, slides: composeMediaSlides(pin, pin.slides) }));
  const [files, songs] = await Promise.all([
    readableMediaUrls(
      composed.flatMap(({ slides, status }) => slides.map(({ url }) => ({ url, status }))),
    ),
    temporaryUrls(
      STORAGE_BUCKETS.musicInbox,
      pins.flatMap(({ song }) => (song?.awaiting_review ? [song.storage_path] : [])),
    ),
  ]);
  return composed.map(({ song, slides, ...pin }) => {
    let music: AdminMediaItem["music"] = null;
    if (song) {
      const { storage_path, awaiting_review: awaitingReview, ...track } = song;
      music = {
        track: { ...track, audio_url: songs.get(storage_path) ?? track.audio_url },
        startSeconds: pin.music_start_seconds,
        awaitingReview,
      };
    }
    return {
      ...pin,
      slides: slides.map((slide) => ({ ...slide, url: files.get(slide.url) ?? slide.url })),
      music,
    };
  });
}

/** Antrean moderasi berhalaman, terbaru dulu. */
export async function getAdminMedia(
  filter: MediaFilter = "all",
  page = 1,
): Promise<Paged<AdminMediaItem>> {
  let pins = detailedPins().orderBy("media.created_at", "desc").orderBy("media.id");
  if (filter !== "all") pins = pins.where("media.status", "=", filter);
  const result = await readPage(pins, page, MEDIA_PAGE_SIZE);
  return { ...result, rows: await withReadableUrls(result.rows) };
}

/**
 * Satu Pin untuk "Edit postingan". `url` tetap alamat kanonis (identitas saat
 * disimpan); `readUrl` yang dibuka editor.
 */
export async function getAdminEditableMedia(id: string): Promise<AdminEditableMedia | null> {
  if (!isUuid(id)) return null;
  const stored = await detailedPins().where("media.id", "=", id).executeTakeFirst();
  if (!stored) return null;
  const [pin] = await withReadableUrls([stored]);
  const slides = composeMediaSlides(stored, stored.slides);
  return {
    id: pin.id,
    title: pin.title,
    caption: pin.caption,
    category: pin.category,
    uploader_name: pin.uploader_name,
    allow_comments: pin.allow_comments,
    album_id: pin.album_id,
    is_pinned: pin.is_pinned,
    status: pin.status,
    source: pin.source,
    created_at: pin.created_at,
    member_ids: pin.tagged_members.map((member) => member.id),
    music: pin.music,
    items: slides.map((slide, index) => ({
      url: slide.url,
      readUrl: pin.slides[index].url,
      type: slide.type,
      mimeType: slide.mime_type,
      width: slide.width,
      height: slide.height,
    })),
  };
}

/** Jumlah per status untuk label tab moderasi. */
export function getMediaStatusCounts(): Promise<Record<MediaFilter, number>> {
  return writeDb()
    .selectFrom("media")
    .select((eb) => [
      eb.fn.countAll<number>().as("all"),
      countWhere(sql`status = 'pending'`).as("pending"),
      countWhere(sql`status = 'approved'`).as("approved"),
      countWhere(sql`status = 'rejected'`).as("rejected"),
    ])
    .executeTakeFirstOrThrow();
}

/** Komentar terbaru lintas Pin untuk moderasi. */
export async function getAdminComments(page = 1): Promise<Paged<AdminComment>> {
  const result = await readPage(
    writeDb()
      .selectFrom("comments")
      .innerJoin("media", "media.id", "comments.media_id")
      .select([
        "comments.id",
        "comments.media_id",
        "comments.author_name",
        "comments.content",
        "comments.device",
        "comments.created_at",
        sql<boolean>`comments.ip_address is not null`.as("has_ip"),
        "media.title",
        "media.type",
        "media.status",
        "media.url",
      ])
      .orderBy("comments.created_at", "desc")
      .orderBy("comments.id"),
    page,
    COMMENTS_PAGE_SIZE,
  );
  const files = await readableMediaUrls(result.rows);
  return {
    ...result,
    rows: result.rows.map(({ title, type, status, url, ...comment }) => ({
      ...comment,
      media: { id: comment.media_id, title, type, status, url: files.get(url) ?? url },
    })),
  };
}

/** Album beserta jumlah Pin yang tampil dan acaranya. */
export function getAdminAlbums({ includeDraftEvents = false } = {}): Promise<AdminAlbum[]> {
  return writeDb()
    .selectFrom("albums")
    .leftJoin("events", (join) =>
      join
        .onRef("events.id", "=", "albums.event_id")
        .on((eb) => eb.or([eb("events.is_published", "=", true), eb.lit(includeDraftEvents)])),
    )
    .selectAll("albums")
    .select([
      "events.title as event_title",
      sql<number>`(
        select count(*) from media where media.album_id = albums.id and media.status = 'approved'
      )`.as("media_count"),
    ])
    .orderBy("albums.created_at", "desc")
    .orderBy("albums.id")
    .execute();
}

/** Pilihan album untuk kartu moderasi. */
export function getAdminAlbumOptions(): Promise<AlbumOption[]> {
  return writeDb()
    .selectFrom("albums")
    .select(["id", "title"])
    .orderBy("created_at", "desc")
    .limit(ALBUM_OPTION_LIMIT)
    .execute();
}
