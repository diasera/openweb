import { sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import { eventPagePath } from "@/lib/agenda/calendar";
import { writeDb } from "@/lib/db";
import { countWhere } from "@/lib/db/count";
import type { NotificationRow } from "@/lib/db/rows";
import { type Paged, readPage } from "../paging";
import type {
  AdminBannedIpRow,
  AdminVisitorRow,
  QuickNotificationTarget,
  VisitorCounts,
  VisitorFilter,
} from "../shapes";

const PAGE_SIZE = 50;
const QUICK_TARGETS = 2;

/** Pengunjung, yang terakhir terlihat lebih dulu. */
export function getVisitors(
  page = 1,
  filter: Exclude<VisitorFilter, "banned"> = "all",
): Promise<Paged<AdminVisitorRow>> {
  let visitors = writeDb()
    .selectFrom("visitors")
    .select([
      "id",
      "ip_address",
      "device",
      "notifications_enabled",
      "visit_count",
      "first_seen_at",
      "last_seen_at",
      sql<boolean>`exists (
        select 1 from banned_ips where banned_ips.ip_address = visitors.ip_address
      )`.as("is_banned"),
    ])
    .orderBy("last_seen_at", "desc")
    .orderBy("id");
  if (filter === "bell") visitors = visitors.where("notifications_enabled", "=", true);
  return readPage(visitors, page, PAGE_SIZE);
}

/** IP yang diblokir beserta kunjungan terakhirnya, bila pernah tercatat. */
export function getBannedIps(page = 1): Promise<Paged<AdminBannedIpRow>> {
  const bans = writeDb()
    .selectFrom("banned_ips")
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom("visitors")
          .select(["device", "visit_count", "last_seen_at"])
          .whereRef("visitors.ip_address", "=", "banned_ips.ip_address")
          .orderBy("last_seen_at", "desc")
          .limit(1)
          .as("latest"),
      (join) => join.onTrue(),
    )
    .select([
      "banned_ips.id",
      "banned_ips.ip_address",
      "banned_ips.reason",
      "banned_ips.created_by",
      "banned_ips.created_at",
      "latest.device",
      "latest.visit_count",
      "latest.last_seen_at",
    ])
    .orderBy("banned_ips.created_at", "desc")
    .orderBy("banned_ips.id");
  return readPage(bans, page, PAGE_SIZE);
}

/** Angka di kepala halaman dan label tabnya. */
export function getVisitorCounts(): Promise<VisitorCounts> {
  return writeDb()
    .selectFrom("visitors")
    .select((eb) => [
      eb.fn.countAll<number>().as("all"),
      countWhere(sql`notifications_enabled`).as("bell"),
      sql<number>`(select count(*) from banned_ips)`.as("banned"),
      sql<number>`(select count(*) from push_subscriptions)`.as("devices"),
    ])
    .executeTakeFirstOrThrow();
}

/** Status lonceng seorang pengunjung. */
export async function isBellEnabled(visitorId: string): Promise<boolean> {
  const visitor = await writeDb()
    .selectFrom("visitors")
    .select("notifications_enabled")
    .where("visitor_id", "=", visitorId)
    .executeTakeFirst();
  return visitor?.notifications_enabled ?? false;
}

export function getSentNotifications(limit = 30): Promise<NotificationRow[]> {
  return writeDb()
    .selectFrom("notifications")
    .selectAll()
    .orderBy("created_at", "desc")
    .limit(limit)
    .execute();
}

/** Konten terbaru sebagai tautan cepat di komposer notifikasi. */
export async function getQuickNotificationTargets(): Promise<QuickNotificationTarget[]> {
  const { posts, events, albums } = await writeDb()
    .selectNoFrom((eb) => [
      jsonArrayFrom(
        eb
          .selectFrom("blog_posts")
          .select(["title", "slug", "excerpt"])
          .where("status", "=", "published")
          .orderBy("published_at", "desc")
          .limit(QUICK_TARGETS),
      ).as("posts"),
      jsonArrayFrom(
        eb
          .selectFrom("events")
          .select(["id", "title", "location"])
          .where("is_published", "=", true)
          .where("starts_at", ">=", sql<string>`now()`)
          .orderBy("starts_at")
          .limit(QUICK_TARGETS),
      ).as("events"),
      jsonArrayFrom(
        eb
          .selectFrom("albums")
          .select(["title", "slug", "description"])
          .orderBy("created_at", "desc")
          .limit(QUICK_TARGETS),
      ).as("albums"),
    ])
    .executeTakeFirstOrThrow();
  const target = (
    kind: QuickNotificationTarget["kind"],
    title: string,
    body: string,
    url: string,
  ): QuickNotificationTarget => ({ kind, title: title.slice(0, 120), body: body.slice(0, 400), url });

  return [
    ...posts.map((post) =>
      target(
        "blog",
        `Artikel baru: ${post.title}`,
        post.excerpt?.trim() || "Baca selengkapnya di halaman Blog.",
        `/blog/${post.slug}`,
      ),
    ),
    ...events.map((event) =>
      target(
        "event",
        `Agenda: ${event.title}`,
        event.location
          ? `Jangan lewatkan kegiatan di ${event.location}. Simpan jadwalnya ke kalender.`
          : "Simpan jadwal kegiatan ini ke kalendermu agar tidak terlewat.",
        eventPagePath(event.id),
      ),
    ),
    ...albums.map((album) =>
      target(
        "album",
        `Album baru: ${album.title}`,
        album.description?.trim() || "Lihat dokumentasi foto dan video terbaru.",
        `/album/${album.slug}`,
      ),
    ),
  ];
}
