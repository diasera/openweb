import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { textMentionsMember } from "./name-match";
import { isMissingRelationError, isSchemaOutdatedError } from "@/lib/database/errors";
import type { MediaRow, MemberMentionRow } from "@/lib/types/database";
import { blogMentionValues, mediaMentionValues } from "./mention-values";

type MentionTarget =
  | { mediaId: string; blogPostId?: never }
  | { blogPostId: string; mediaId?: never };

type MentionWriteRow = Pick<
  MemberMentionRow,
  "member_id" | "media_id" | "blog_post_id"
>;
type MentionScope = {
  column: "member_id" | "media_id" | "blog_post_id";
  id: string;
};
type MentionSyncContext = "sync" | "rebuild";
type MentionDatabaseError = Parameters<typeof isMissingRelationError>[0];

function targetColumn(target: MentionTarget): MentionScope {
  if ("mediaId" in target && target.mediaId) {
    return { column: "media_id" as const, id: target.mediaId };
  }
  if ("blogPostId" in target && target.blogPostId) {
    return { column: "blog_post_id" as const, id: target.blogPostId };
  }
  throw new Error("Target mention tidak valid.");
}

function mentionKey(row: MentionWriteRow): string | null {
  if (row.media_id) return `media:${row.member_id}:${row.media_id}`;
  if (row.blog_post_id) return `blog:${row.member_id}:${row.blog_post_id}`;
  return null;
}

function logMentionDatabaseError(
  context: MentionSyncContext,
  stage: string,
  error: MentionDatabaseError,
) {
  if (isMissingRelationError(error)) return;
  console.error(
    `[member-mentions:${context}-${stage}]`,
    error.message ?? "Kesalahan database tidak diketahui.",
  );
}

/**
 * Ganti indeks mention tanpa jendela data kosong: tulis seluruh target dahulu,
 * lalu hapus hanya baris lama yang tidak lagi diinginkan.
 */
async function replaceMemberMentions(
  sb: ReturnType<typeof createAdminSupabase>,
  scope: MentionScope,
  desiredRows: MentionWriteRow[],
  context: MentionSyncContext,
): Promise<void> {
  const { data: existingRows, error: readError } = await sb
    .from("member_mentions")
    .select("id, member_id, media_id, blog_post_id")
    .eq(scope.column, scope.id);
  if (readError) {
    logMentionDatabaseError(context, "read-existing", readError);
    return;
  }

  const mediaRows = desiredRows.filter((row) => row.media_id !== null);
  if (mediaRows.length > 0) {
    const { error } = await sb.from("member_mentions").upsert(mediaRows, {
      onConflict: "member_id,media_id",
    });
    if (error) {
      logMentionDatabaseError(context, "upsert-media", error);
      return;
    }
  }

  const blogRows = desiredRows.filter((row) => row.blog_post_id !== null);
  if (blogRows.length > 0) {
    const { error } = await sb.from("member_mentions").upsert(blogRows, {
      onConflict: "member_id,blog_post_id",
    });
    if (error) {
      logMentionDatabaseError(context, "upsert-blog", error);
      return;
    }
  }

  const desiredKeys = new Set(
    desiredRows.flatMap((row) => {
      const key = mentionKey(row);
      return key ? [key] : [];
    }),
  );
  const staleIds = (existingRows ?? []).flatMap((row) => {
    const key = mentionKey(row);
    return key && desiredKeys.has(key) ? [] : [row.id];
  });
  if (staleIds.length === 0) return;

  const { error: deleteError } = await sb
    .from("member_mentions")
    .delete()
    .in("id", staleIds);
  if (deleteError) {
    logMentionDatabaseError(context, "delete-stale", deleteError);
  }
}

/** Sinkronisasi pusat setiap kali admin menyimpan media atau blog. */
export async function syncMemberMentions(
  target: MentionTarget,
  searchableValues: unknown[],
): Promise<void> {
  const sb = createAdminSupabase();
  const { data: members, error: memberError } = await sb
    .from("members")
    .select("id, name");
  if (memberError) {
    console.error("[member-mentions:members]", memberError.message);
    return;
  }

  const matched = (members ?? []).filter((member) =>
    textMentionsMember(member.name, searchableValues),
  );
  const destination = targetColumn(target);
  await replaceMemberMentions(
    sb,
    destination,
    matched.map((member) => ({
      member_id: member.id,
      media_id: destination.column === "media_id" ? destination.id : null,
      blog_post_id:
        destination.column === "blog_post_id" ? destination.id : null,
    })),
    "sync",
  );
}

/**
 * Tag anggota sebuah pin dari teks detailnya — saat pin dibuat dan saat
 * "Edit postingan" disimpan. Hanya pin admin yang menandai anggota (sama
 * dengan rebuild & pemindaian cadangan di activity.ts): teks kiriman publik
 * tidak boleh memasukkan konten ke riwayat profil seseorang.
 */
export async function syncMediaMentions(
  mediaId: string,
  media: Pick<MediaRow, "source" | "title" | "category" | "caption" | "uploader_name">,
): Promise<void> {
  if (media.source !== "admin") return;
  await syncMemberMentions({ mediaId }, mediaMentionValues(media));
}

const REBUILD_BATCH_SIZE = 500;

/** Nama anggota baru/diubah perlu dicocokkan kembali dengan konten lama secara berhalaman. */
export async function rebuildMentionsForMember(
  memberId: string,
  memberName: string,
): Promise<void> {
  const sb = createAdminSupabase();
  const rows: MentionWriteRow[] = [];

  for (let offset = 0; ; offset += REBUILD_BATCH_SIZE) {
    const { data, error } = await sb
      .from("media")
      .select("id, title, category, caption, uploader_name")
      .eq("source", "admin")
      .order("id", { ascending: true })
      .range(offset, offset + REBUILD_BATCH_SIZE - 1);
    if (error) {
      console.error("[member-mentions:rebuild-media]", error.message);
      return;
    }
    const batch = data ?? [];
    for (const media of batch) {
      if (textMentionsMember(memberName, mediaMentionValues(media))) {
        rows.push({ member_id: memberId, media_id: media.id, blog_post_id: null });
      }
    }
    if (batch.length < REBUILD_BATCH_SIZE) break;
  }

  let useContentText = true;
  for (let offset = 0; ; offset += REBUILD_BATCH_SIZE) {
    const query = sb
      .from("blog_posts")
      .select(
        useContentText
          ? "id, title, excerpt, category, tags, author_name, content_text"
          : "id, title, excerpt, category, tags, author_name, content_html",
      )
      .order("id", { ascending: true })
      .range(offset, offset + REBUILD_BATCH_SIZE - 1);
    const result = await query;
    if (result.error && useContentText && isSchemaOutdatedError(result.error)) {
      useContentText = false;
      offset -= REBUILD_BATCH_SIZE;
      continue;
    }
    if (result.error) {
      console.error("[member-mentions:rebuild-blog]", result.error.message);
      return;
    }
    const batch = (result.data ?? []) as unknown as Array<{
      id: string;
      title: string;
      excerpt: string | null;
      category: string | null;
      tags: string[] | null;
      author_name: string | null;
      content_text?: string | null;
      content_html?: string | null;
    }>;
    for (const post of batch) {
      if (textMentionsMember(memberName, blogMentionValues(post))) {
        rows.push({ member_id: memberId, media_id: null, blog_post_id: post.id });
      }
    }
    if (batch.length < REBUILD_BATCH_SIZE) break;
  }

  await replaceMemberMentions(
    sb,
    { column: "member_id", id: memberId },
    rows,
    "rebuild",
  );
}
