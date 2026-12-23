import type { Insertable } from "kysely";
import type { MemberMentionsTable } from "@/lib/db/schema.gen";
import { blogMentionValues } from "@/lib/members/mention-values";
import { textMentionsMember } from "@/lib/members/name-match";
import { normalizeMemberTagIds } from "@/lib/members/tags";
import { type Change, transaction } from "./job";

type MentionColumn = "blog_post_id" | "media_id" | "member_id";

/**
 * Samakan sebutan milik satu Pin, artikel, atau anggota dengan daftar barunya.
 * Yang sudah tercatat dibiarkan, jadi urutan aktivitas anggota tidak berubah.
 */
async function replaceMentions(
  change: Change,
  owner: { column: MentionColumn; id: string },
  column: MentionColumn,
  ids: readonly string[],
): Promise<void> {
  let dropped = change
    .deleteFrom("member_mentions")
    .where(owner.column, "=", owner.id)
    .where(column, "is not", null);
  if (ids.length > 0) dropped = dropped.where(column, "not in", ids);
  await dropped.execute();
  if (ids.length === 0) return;
  // Nama kolomnya ditentukan pemanggil, jadi TypeScript tidak bisa menurunkan bentuk barisnya.
  const rows: unknown = ids.map((id) => ({ [owner.column]: owner.id, [column]: id }));
  await change
    .insertInto("member_mentions")
    .values(rows as Insertable<MemberMentionsTable>[])
    .onConflict((conflict) => conflict.doNothing())
    .execute();
}

/**
 * Tag anggota sebuah Pin, persis seperti pilihan pengguna. ID yang bukan
 * anggota situs dibuang, dan anggotanya ditahan supaya tidak terhapus sebelum
 * Pin-nya selesai disimpan.
 */
export async function tagMembers(
  change: Change,
  pinId: string,
  memberIds: readonly string[],
): Promise<void> {
  const requested = normalizeMemberTagIds(memberIds);
  const known =
    requested.length > 0
      ? await change
          .selectFrom("members")
          .select("id")
          .where("id", "in", requested)
          .orderBy("id")
          .forKeyShare()
          .execute()
      : [];
  const existing = new Set(known.map((member) => member.id));
  const tagged = normalizeMemberTagIds(requested, existing);
  await replaceMentions(change, { column: "media_id", id: pinId }, "member_id", tagged);
}

/** Anggota yang namanya muncul di sebuah artikel. */
export async function mentionMembers(
  change: Change,
  postId: string,
  values: unknown[],
): Promise<void> {
  const members = await change
    .selectFrom("members")
    .select(["id", "name"])
    .orderBy("id")
    .forKeyShare()
    .execute();
  const mentioned = members.flatMap((member) =>
    textMentionsMember(member.name, values) ? [member.id] : [],
  );
  await replaceMentions(change, { column: "blog_post_id", id: postId }, "member_id", mentioned);
}

/**
 * Cocokkan lagi nama seorang anggota dengan semua artikel, setelah ia
 * ditambahkan atau berganti nama. Tag Pin adalah pilihan pengguna, jadi tidak
 * ikut dihitung ulang.
 */
export function relinkMember(memberId: string): Promise<void> {
  return transaction(async (change) => {
    const member = await change
      .selectFrom("members")
      .select("name")
      .where("id", "=", memberId)
      .forKeyShare()
      .executeTakeFirst();
    if (!member) return;
    const posts = await change
      .selectFrom("blog_posts")
      .select(["id", "title", "excerpt", "category", "tags", "author_name", "content_text"])
      .orderBy("id")
      .forKeyShare()
      .execute();
    const mentioning = posts.flatMap((post) =>
      textMentionsMember(member.name, blogMentionValues(post)) ? [post.id] : [],
    );
    await replaceMentions(
      change,
      { column: "member_id", id: memberId },
      "blog_post_id",
      mentioning,
    );
  });
}
