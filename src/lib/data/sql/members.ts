import { sql, type SqlBool } from "kysely";
import { readDb } from "@/lib/db";
import { countRows } from "@/lib/db/count";
import type { MemberRow } from "@/lib/db/rows";
import {
  blogActivityItem,
  mediaActivityItem,
  type MemberActivityItem,
  newestActivity,
} from "@/lib/members/activity";
import { isUuid } from "@/lib/utils/id";
import type { MemberTagPair, PublicMedia, PublicPost } from "../shapes";

/** Riwayat terpanjang per jenis; yang ditampilkan dibatasi `newestActivity`. */
const ACTIVITY_LIMIT = 60;

export function getMembers(limit?: number): Promise<MemberRow[]> {
  const members = readDb()
    .selectFrom("members")
    .selectAll()
    .orderBy("sort_order")
    .orderBy("created_at")
    .orderBy("id");
  return (limit ? members.limit(limit) : members).execute();
}

/**
 * Profil dari slug, UUID lama, atau slug sebelum namanya diganti. Halaman
 * mengalihkan dua bentuk terakhir ke alamat barunya.
 */
export async function getMemberByProfileKey(key: string): Promise<MemberRow | null> {
  const id = isUuid(key) ? key : null;
  const member = await readDb()
    .selectFrom("members")
    .selectAll()
    .where(sql<SqlBool>`slug = ${key} or id = ${id}::uuid or ${key} = any(previous_slugs)`)
    .orderBy(sql`case when slug = ${key} then 0 when id = ${id}::uuid then 1 else 2 end`)
    .orderBy("created_at")
    .limit(1)
    .executeTakeFirst();
  return member ?? null;
}

export const getMemberCount = () => countRows(readDb().selectFrom("members"));

/** Pin dan artikel yang menyebut seorang anggota, terbaru dulu. */
export async function getMemberActivity(member: MemberRow): Promise<MemberActivityItem[]> {
  const [media, posts] = await Promise.all([
    readDb()
      .selectFrom("member_mentions")
      .innerJoin("media", "media.id", "member_mentions.media_id")
      .select([
        "media.id",
        "media.type",
        "media.title",
        "media.caption",
        "media.uploader_name",
        "media.url",
        "media.created_at",
      ])
      .where("member_mentions.member_id", "=", member.id)
      .where("media.status", "=", "approved")
      .orderBy("media.created_at", "desc")
      .limit(ACTIVITY_LIMIT)
      .execute(),
    readDb()
      .selectFrom("member_mentions")
      .innerJoin("blog_posts", "blog_posts.id", "member_mentions.blog_post_id")
      .select([
        "blog_posts.id",
        "blog_posts.title",
        "blog_posts.slug",
        "blog_posts.excerpt",
        "blog_posts.cover_image_url",
        "blog_posts.published_at",
        "blog_posts.created_at",
      ])
      .where("member_mentions.member_id", "=", member.id)
      .where("blog_posts.status", "=", "published")
      .orderBy(sql`coalesce(blog_posts.published_at, blog_posts.created_at)`, "desc")
      .limit(ACTIVITY_LIMIT)
      .execute(),
  ]);
  return newestActivity([...media.map(mediaActivityItem), ...posts.map(blogActivityItem)]);
}

function mentionedMembers(column: "media_id" | "blog_post_id", id: string): Promise<MemberRow[]> {
  return readDb()
    .selectFrom("member_mentions")
    .innerJoin("members", "members.id", "member_mentions.member_id")
    .selectAll("members")
    .where(`member_mentions.${column}`, "=", id)
    .orderBy("members.sort_order")
    .orderBy("members.created_at")
    .orderBy("members.id")
    .execute();
}

/** Anggota yang ditandai pada sebuah Pin. */
export const getMentionedMembersForMedia = (media: PublicMedia): Promise<MemberRow[]> =>
  mentionedMembers("media_id", media.id);

/** Anggota yang disebut pada sebuah artikel. */
export const getMentionedMembersForPost = (post: PublicPost): Promise<MemberRow[]> =>
  mentionedMembers("blog_post_id", post.id);

/** Seluruh tag anggota pada Pin yang tayang, untuk Kilas Balik. */
export function getMediaMemberTagPairs(): Promise<MemberTagPair[] | null> {
  return readDb()
    .selectFrom("member_mentions")
    .select(["member_id", "media_id"])
    .where("media_id", "is not", null)
    .$narrowType<{ media_id: string }>()
    .execute();
}
