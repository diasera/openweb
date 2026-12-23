import { sql } from "kysely";
import { writeDb } from "@/lib/db";
import type { BlogPostRow, EventRow, PostStatus } from "@/lib/db/rows";
import { blogMentionValues } from "@/lib/members/mention-values";
import { slugify } from "@/lib/utils/slug";
import { asJson, orGone, transaction } from "./job";
import { mentionMembers } from "./mentions";
import { claimSlug, renamedFrom } from "./slugs";

// ---- Agenda ---------------------------------------------------------------------

export type EventDraft = Pick<
  EventRow,
  "description" | "ends_at" | "is_published" | "location" | "starts_at" | "title" | "url"
>;

/** `id: null` = acara baru. */
export async function saveEvent(
  id: string | null,
  event: EventDraft,
  adminId: string,
): Promise<void> {
  const db = writeDb();
  if (!id) {
    await db.insertInto("events").values({ ...event, created_by: adminId }).execute();
    return;
  }
  await db
    .updateTable("events")
    .set(event)
    .where("id", "=", id)
    .returning("id")
    .executeTakeFirstOrThrow(orGone());
}

/** Album acaranya tetap ada, hanya dilepas dari acara ini. */
export async function deleteEvent(id: string): Promise<void> {
  await writeDb()
    .deleteFrom("events")
    .where("id", "=", id)
    .returning("id")
    .executeTakeFirstOrThrow(orGone());
}

// ---- Album ----------------------------------------------------------------------

export interface AlbumDraft {
  title: string;
  description: string | null;
  eventId: string | null;
}

/**
 * Simpan album; yang dikembalikan slug lama dan barunya. Tanpa `seesDrafts`,
 * admin tidak bisa menautkan acara yang belum diterbitkan.
 */
export function saveAlbum(
  id: string | null,
  { title, description, eventId }: AlbumDraft,
  { adminId, seesDrafts }: { adminId: string; seesDrafts: boolean },
): Promise<string[]> {
  const unknownEvent = "Acara tidak ditemukan atau belum diterbitkan.";
  return transaction(
    async (change) => {
      const current = id
        ? await change
            .selectFrom("albums")
            .select(["id", "slug", "previous_slugs", "event_id"])
            .where("id", "=", id)
            .forUpdate()
            .executeTakeFirstOrThrow(orGone("Album tidak ditemukan."))
        : null;
      if (eventId && !seesDrafts && eventId !== current?.event_id) {
        await change
          .selectFrom("events")
          .select("id")
          .where("id", "=", eventId)
          .where("is_published", "=", true)
          .executeTakeFirstOrThrow(orGone(unknownEvent));
      }
      const slug = await claimSlug(change, "albums", slugify(title, "album"), current);
      const values = { title, description, event_id: eventId, slug };
      if (!current) {
        await change
          .insertInto("albums")
          .values({ ...values, created_by: adminId })
          .execute();
        return [slug];
      }
      await change
        .updateTable("albums")
        .set({ ...values, ...renamedFrom(current, slug) })
        .where("id", "=", current.id)
        .execute();
      return [slug, current.slug];
    },
    { missing: unknownEvent },
  );
}

/** Pin di dalamnya tetap ada, hanya dilepas dari albumnya. */
export async function deleteAlbum(id: string): Promise<string> {
  const { slug } = await writeDb()
    .deleteFrom("albums")
    .where("id", "=", id)
    .returning("slug")
    .executeTakeFirstOrThrow(orGone());
  return slug;
}

// ---- Artikel --------------------------------------------------------------------

export type PostDraft = Pick<
  BlogPostRow,
  "category" | "content_html" | "excerpt" | "status" | "tags" | "title"
> & {
  content_json: object | null;
  /** Tidak diisi = sampulnya tidak berubah. */
  cover_image_url?: string | null;
};

/** Isi sebelum disimpan atau dihapus, untuk membersihkan gambar yang tidak dipakai lagi. */
export type PreviousPost = Pick<BlogPostRow, "content_html" | "cover_image_url" | "slug">;

export interface SavedPost {
  id: string;
  slug: string;
  previous: PreviousPost | null;
}

/** Tanggal terbit hanya diisi saat artikel pertama kali terbit. */
const FIRST_PUBLISHED = sql<string>`coalesce(published_at, now())`;

/** Simpan artikel beserta sebutan anggotanya. `id: null` = artikel baru. */
export function savePost(
  id: string | null,
  { content_json: contentJson, ...post }: PostDraft,
  author: { id: string; name: string },
): Promise<SavedPost> {
  const publishing = post.status === "published";
  return transaction(async (change) => {
    const current = id
      ? await change
          .selectFrom("blog_posts")
          .select([
            "id",
            "slug",
            "previous_slugs",
            "published_at",
            "author_name",
            "cover_image_url",
            "content_html",
          ])
          .where("id", "=", id)
          .forUpdate()
          .executeTakeFirstOrThrow(orGone())
      : null;
    const slug = await claimSlug(change, "blog_posts", slugify(post.title), current);
    const values = { ...post, content_json: asJson(contentJson), slug };
    const saved = current
      ? await change
          .updateTable("blog_posts")
          .set({
            ...values,
            // Hanya alamat yang pernah terbit yang perlu dialihkan.
            ...(current.published_at && renamedFrom(current, slug)),
            ...(publishing && { published_at: FIRST_PUBLISHED }),
          })
          .where("id", "=", current.id)
          .returning("id")
          .executeTakeFirstOrThrow()
      : await change
          .insertInto("blog_posts")
          .values({
            ...values,
            author_id: author.id,
            author_name: author.name,
            ...(publishing && { published_at: sql<string>`now()` }),
          })
          .returning("id")
          .executeTakeFirstOrThrow();
    const authorName = current ? current.author_name : author.name;
    await mentionMembers(
      change,
      saved.id,
      blogMentionValues({ ...post, author_name: authorName }),
    );
    return { id: saved.id, slug, previous: current };
  });
}

export async function setPostStatus(id: string, status: PostStatus): Promise<string> {
  const { slug } = await writeDb()
    .updateTable("blog_posts")
    .set({ status, ...(status === "published" && { published_at: FIRST_PUBLISHED }) })
    .where("id", "=", id)
    .returning("slug")
    .executeTakeFirstOrThrow(orGone());
  return slug;
}

export function deletePost(id: string): Promise<PreviousPost> {
  return writeDb()
    .deleteFrom("blog_posts")
    .where("id", "=", id)
    .returning(["slug", "cover_image_url", "content_html"])
    .executeTakeFirstOrThrow(orGone());
}

/**
 * Berkas gambar yang masih muncul di sampul atau isi artikel mana pun. Gambar
 * di dalam artikel hanya tercatat di HTML-nya, jadi yang dicari namanya.
 */
export async function articleFilesInUse(names: readonly string[]): Promise<Set<string>> {
  if (names.length === 0) return new Set();
  const { rows } = await sql<{ name: string }>`
    select name from unnest(${names}::text[]) as name
    where name <> '' and exists (
      select 1 from blog_posts
      where strpos(coalesce(cover_image_url, ''), name) > 0 or strpos(content_html, name) > 0
    )
  `.execute(writeDb());
  return new Set(rows.map((row) => row.name));
}

// ---- Pengumuman -------------------------------------------------------------------

export async function addNotification(
  notification: { title: string; body: string | null; url: string | null },
  adminId: string,
): Promise<string> {
  const { id } = await writeDb()
    .insertInto("notifications")
    .values({ ...notification, created_by: adminId })
    .returning("id")
    .executeTakeFirstOrThrow();
  return id;
}

export async function deleteNotification(id: string): Promise<void> {
  await writeDb()
    .deleteFrom("notifications")
    .where("id", "=", id)
    .returning("id")
    .executeTakeFirstOrThrow(orGone());
}
