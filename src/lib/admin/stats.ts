import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { AdminFeature } from "@/lib/constants";

/** Ringkasan angka untuk halaman Ringkasan profil admin. */
export interface AdminStats {
  mediaPending: number;
  mediaApproved: number;
  mediaTotal: number;
  members: number;
  messagesUnread: number;
  messagesTotal: number;
  visitors: number;
  bellSubscribers: number;
  postsPublished: number;
  postsTotal: number;
  eventsUpcoming: number;
}

/** Ambil count dari sebuah query builder head:true (DRY untuk semua statistik). */
export async function countHead(
  q: PromiseLike<{ count: number | null }>,
): Promise<number> {
  return (await q).count ?? 0;
}

export const HEAD_COUNT = { count: "exact" as const, head: true };

/**
 * Baca statistik dasbor sesuai hak fitur admin. Admin tanpa izin suatu fitur
 * tidak mengeksekusi query maupun menerima angka fitur tersebut.
 */
export async function getAdminStats(
  features?: readonly AdminFeature[],
): Promise<AdminStats> {
  const sb = createAdminSupabase();
  const nowIso = new Date().toISOString();
  const allowed = (feature: AdminFeature) =>
    !features || features.includes("stats") || features.includes(feature);
  const zero = Promise.resolve(0);

  const canMedia = allowed("media");
  const canMembers = allowed("anggota");
  const canMessages = allowed("pesan");
  const canVisitors = allowed("pengunjung");
  const canBlog = allowed("blog");
  const canAgenda = allowed("agenda");

  const [
    mediaPending,
    mediaApproved,
    mediaTotal,
    members,
    messagesUnread,
    messagesTotal,
    visitors,
    bellSubscribers,
    postsPublished,
    postsTotal,
    eventsUpcoming,
  ] = await Promise.all([
    canMedia ? countHead(sb.from("media").select("id", HEAD_COUNT).eq("status", "pending")) : zero,
    canMedia ? countHead(sb.from("media").select("id", HEAD_COUNT).eq("status", "approved")) : zero,
    canMedia ? countHead(sb.from("media").select("id", HEAD_COUNT)) : zero,
    canMembers ? countHead(sb.from("members").select("id", HEAD_COUNT)) : zero,
    canMessages ? countHead(sb.from("messages").select("id", HEAD_COUNT).eq("is_read", false)) : zero,
    canMessages ? countHead(sb.from("messages").select("id", HEAD_COUNT)) : zero,
    canVisitors ? countHead(sb.from("visitors").select("id", HEAD_COUNT)) : zero,
    canVisitors
      ? countHead(
          sb
            .from("visitors")
            .select("id", HEAD_COUNT)
            .eq("notifications_enabled", true),
        )
      : zero,
    canBlog
      ? countHead(
          sb
            .from("blog_posts")
            .select("id", HEAD_COUNT)
            .eq("status", "published"),
        )
      : zero,
    canBlog ? countHead(sb.from("blog_posts").select("id", HEAD_COUNT)) : zero,
    canAgenda
      ? countHead(sb.from("events").select("id", HEAD_COUNT).gte("starts_at", nowIso))
      : zero,
  ]);

  return {
    mediaPending,
    mediaApproved,
    mediaTotal,
    members,
    messagesUnread,
    messagesTotal,
    visitors,
    bellSubscribers,
    postsPublished,
    postsTotal,
    eventsUpcoming,
  };
}
