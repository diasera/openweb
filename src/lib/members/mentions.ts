import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { textMentionsMember } from "./name-match";
import { isMissingRelationError, isSchemaOutdatedError } from "@/lib/database/errors";
import type { MemberMentionRow } from "@/lib/types/database";
import { blogMentionValues } from "./mention-values";
import { normalizeMemberTagIds } from "./tags";

/** Pencocokan nama otomatis kini khusus artikel; tag pin dipilih pengguna. */
type MentionTarget = { blogPostId: string };

type MentionWriteRow = Pick<
  MemberMentionRow,
  "member_id" | "media_id" | "blog_post_id"
>;
type MentionScope = {
  column: "member_id" | "media_id" | "blog_post_id";
  id: string;
  /** Batasi penggantian pada baris artikel; tag pin pilihan pengguna tidak disentuh. */
  only?: "blog";
};
type MentionSyncContext = "sync" | "rebuild";
type MentionDatabaseError = Parameters<typeof isMissingRelationError>[0];

function targetColumn(target: MentionTarget): MentionScope {
  if (target.blogPostId) {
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
  let existingQuery = sb
    .from("member_mentions")
    .select("id, member_id, media_id, blog_post_id")
    .eq(scope.column, scope.id);
  if (scope.only === "blog") {
    existingQuery = existingQuery.not("blog_post_id", "is", null);
  }
  const { data: existingRows, error: readError } = await existingQuery;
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

/** Sinkronisasi sebutan anggota setiap kali admin menyimpan artikel. */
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
      media_id: null,
      blog_post_id: destination.id,
    })),
    "sync",
  );
}

/**
 * Simpan tag anggota sebuah pin persis seperti pilihan di Buat Pin atau Edit
 * postingan; nama di teks hanya menjadi saran di form. ID yang bukan anggota
 * situs dibuang. Tag kiriman pengunjung baru terbaca publik setelah pinnya
 * disetujui (RLS `member_mentions` hanya membuka pin approved).
 */
export async function setMediaMemberTags(
  mediaId: string,
  memberIds: readonly string[],
): Promise<void> {
  const sb = createAdminSupabase();
  const requested = normalizeMemberTagIds(memberIds);
  let known = new Set<string>();
  if (requested.length > 0) {
    const { data, error } = await sb.from("members").select("id").in("id", requested);
    if (error) {
      console.error("[member-mentions:tag-members]", error.message);
      return;
    }
    known = new Set((data ?? []).map((member) => member.id));
  }
  await replaceMemberMentions(
    sb,
    { column: "media_id", id: mediaId },
    normalizeMemberTagIds(requested, known).map((memberId) => ({
      member_id: memberId,
      media_id: mediaId,
      blog_post_id: null,
    })),
    "sync",
  );
}

const REBUILD_BATCH_SIZE = 500;

/**
 * Nama anggota baru/diubah dicocokkan kembali dengan artikel lama secara
 * berhalaman. Tag pin adalah pilihan pengguna, jadi tidak ikut dihitung ulang.
 */
export async function rebuildMentionsForMember(
  memberId: string,
  memberName: string,
): Promise<void> {
  const sb = createAdminSupabase();
  const rows: MentionWriteRow[] = [];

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
    { column: "member_id", id: memberId, only: "blog" },
    rows,
    "rebuild",
  );
}
