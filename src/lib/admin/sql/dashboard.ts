import { type RawBuilder, sql } from "kysely";
import type { AdminFeature } from "@/lib/constants";
import { writeDb } from "@/lib/db";
import { readableMediaUrls } from "@/lib/media/files";
import { pushPublicKey } from "@/lib/push/vapid";
import { storageKeySource } from "@/lib/secrets";
import type {
  AdminDashboardData,
  AdminStats,
  DashboardMessage,
  DashboardQueueItem,
} from "../shapes";

const QUEUE_PREVIEW_LIMIT = 6;
const MESSAGE_PREVIEW_LIMIT = 4;

type Counts = AdminStats & { devices: number };

/** Tiap angka beserta izin yang dibutuhkan untuk melihatnya. */
const COUNTS: Record<keyof Counts, readonly [AdminFeature, RawBuilder<number>]> = {
  mediaPending: ["media", sql`(select count(*) from media where status = 'pending')`],
  mediaApproved: ["media", sql`(select count(*) from media where status = 'approved')`],
  mediaTotal: ["media", sql`(select count(*) from media)`],
  members: ["anggota", sql`(select count(*) from members)`],
  messagesUnread: ["pesan", sql`(select count(*) from messages where not is_read)`],
  messagesTotal: ["pesan", sql`(select count(*) from messages)`],
  visitors: ["pengunjung", sql`(select count(*) from visitors)`],
  bellSubscribers: ["pengunjung", sql`(select count(*) from visitors where notifications_enabled)`],
  postsPublished: ["blog", sql`(select count(*) from blog_posts where status = 'published')`],
  postsTotal: ["blog", sql`(select count(*) from blog_posts)`],
  eventsUpcoming: ["agenda", sql`(select count(*) from events where starts_at >= now())`],
  devices: ["pengunjung", sql`(select count(*) from push_subscriptions)`],
};

const maySee = (features: readonly AdminFeature[], feature: AdminFeature) =>
  features.includes("stats") || features.includes(feature);

/** Angka fitur yang tidak diizinkan tidak pernah dihitung, apalagi dikirim. */
async function readCounts(features: readonly AdminFeature[]): Promise<Counts> {
  const columns = Object.entries(COUNTS).map(
    ([name, [feature, count]]) =>
      sql`${maySee(features, feature) ? count : sql.lit(0)} as ${sql.ref(name)}`,
  );
  const { rows } = await sql<Counts>`select ${sql.join(columns)}`.execute(writeDb());
  return rows[0];
}

/** Kiriman terbaru yang menunggu ditinjau. */
async function getModerationQueue(): Promise<DashboardQueueItem[]> {
  const queue = await writeDb()
    .selectFrom("media")
    .select(["id", "type", "url", "title", "caption", "created_at"])
    .where("status", "=", "pending")
    .orderBy("created_at", "desc")
    .limit(QUEUE_PREVIEW_LIMIT)
    .execute();
  const files = await readableMediaUrls(queue.map(({ url }) => ({ url, status: "pending" })));
  return queue.map((item) => ({ ...item, url: files.get(item.url) ?? item.url }));
}

/** Pesan terbaru, yang belum dibaca lebih dulu. */
function getRecentMessages(): Promise<DashboardMessage[]> {
  return writeDb()
    .selectFrom("messages")
    .select(["id", "content", "created_at", "is_read", "is_pinned"])
    .orderBy("is_read")
    .orderBy("created_at", "desc")
    .limit(MESSAGE_PREVIEW_LIMIT)
    .execute();
}

/**
 * Isi dasbor. Pratinjau antrean dan pesan hanya dibaca bila
 * akun berizin atas fiturnya, jadi admin tanpa izin media tidak pernah menerima
 * alamat kiriman yang belum dimoderasi.
 */
export async function getAdminDashboard(
  features: readonly AdminFeature[],
): Promise<AdminDashboardData> {
  const [{ devices, ...stats }, queue, messages, pushKey, uploads] = await Promise.all([
    readCounts(features),
    features.includes("media") ? getModerationQueue() : [],
    features.includes("pesan") ? getRecentMessages() : [],
    pushPublicKey(),
    storageKeySource(),
  ]);
  return {
    stats,
    queue,
    messages,
    push: maySee(features, "pengunjung")
      ? { ready: pushKey !== null, devices }
      : null,
    uploadsReady: features.includes("setting") ? uploads !== null : null,
  };
}
