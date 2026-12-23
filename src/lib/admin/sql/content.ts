import { sql } from "kysely";
import { writeDb } from "@/lib/db";
import { countWhere } from "@/lib/db/count";
import type { BlogPostRow, MusicTrackRow } from "@/lib/db/rows";
import { isUuid } from "@/lib/utils/id";
import { type Paged, readPage } from "../paging";
import {
  ADMIN_MESSAGE_COLUMNS,
  ADMIN_POST_COLUMNS,
  type AdminEventPage,
  type AdminMessageRow,
  type AdminPostListItem,
  type BlogFilter,
  type EventOption,
  type MessageFilter,
} from "../shapes";

const PAGE_SIZE = 30;
const EVENT_OPTION_LIMIT = 100;

// ---- Agenda ---------------------------------------------------------------------

/** Semua agenda (termasuk draf), terbaru dulu. */
export async function getAdminEvents(page = 1): Promise<AdminEventPage> {
  const events = writeDb()
    .selectFrom("events")
    .selectAll()
    .orderBy("starts_at", "desc")
    .orderBy("id");
  return { result: await readPage(events, page, PAGE_SIZE), fetchedAt: Date.now() };
}

/** Pilihan acara untuk dialog album. */
export function getAdminEventOptions({ includeDrafts = false } = {}): Promise<EventOption[]> {
  let events = writeDb().selectFrom("events").select(["id", "title", "starts_at"]);
  if (!includeDrafts) events = events.where("is_published", "=", true);
  return events.orderBy("starts_at", "desc").limit(EVENT_OPTION_LIMIT).execute();
}

// ---- Artikel --------------------------------------------------------------------

export function getAdminPosts(
  filter: BlogFilter = "all",
  page = 1,
): Promise<Paged<AdminPostListItem>> {
  let posts = writeDb()
    .selectFrom("blog_posts")
    .select(ADMIN_POST_COLUMNS)
    .orderBy("updated_at", "desc")
    .orderBy("id");
  if (filter !== "all") posts = posts.where("status", "=", filter);
  return readPage(posts, page, PAGE_SIZE);
}

/** Jumlah artikel per status untuk label tab. */
export function getPostStatusCounts(): Promise<Record<BlogFilter, number>> {
  return writeDb()
    .selectFrom("blog_posts")
    .select((eb) => [
      eb.fn.countAll<number>().as("all"),
      countWhere(sql`status = 'published'`).as("published"),
      countWhere(sql`status = 'draft'`).as("draft"),
      countWhere(sql`status = 'archived'`).as("archived"),
    ])
    .executeTakeFirstOrThrow();
}

export async function getPostById(id: string): Promise<BlogPostRow | null> {
  if (!isUuid(id)) return null;
  const post = await writeDb()
    .selectFrom("blog_posts")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  return post ?? null;
}

// ---- Pesan ----------------------------------------------------------------------

export function getAdminMessages(
  page = 1,
  filter: MessageFilter = "all",
): Promise<Paged<AdminMessageRow>> {
  let messages = writeDb()
    .selectFrom("messages")
    .select(ADMIN_MESSAGE_COLUMNS)
    .orderBy("created_at", "desc")
    .orderBy("id");
  if (filter === "unread") messages = messages.where("is_read", "=", false);
  if (filter === "pinned") messages = messages.where("is_pinned", "=", true);
  return readPage(messages, page, PAGE_SIZE);
}

/** Jumlah per filter untuk label tab kotak pesan. */
export function getMessageCounts(): Promise<Record<MessageFilter, number>> {
  return writeDb()
    .selectFrom("messages")
    .select((eb) => [
      eb.fn.countAll<number>().as("all"),
      countWhere(sql`not is_read`).as("unread"),
      countWhere(sql`is_pinned`).as("pinned"),
    ])
    .executeTakeFirstOrThrow();
}

// ---- Musik ----------------------------------------------------------------------

/** Isi pustaka. Lagu kiriman yang belum disetujui ditinjau di Media, bukan di sini. */
export function getAdminMusicTracks(): Promise<MusicTrackRow[]> {
  return writeDb()
    .selectFrom("music_tracks")
    .selectAll()
    .where("pending_media_id", "is", null)
    .orderBy("sort_order")
    .orderBy("created_at")
    .execute();
}
