import { sql, type SqlBool } from "kysely";
import { readDb } from "@/lib/db";
import { PUBLIC_NOTIFICATION_COLUMNS, type PublicNotification } from "../shapes";

export function getNotifications(limit: number): Promise<PublicNotification[]> {
  return readDb()
    .selectFrom("notifications")
    .select(PUBLIC_NOTIFICATION_COLUMNS)
    .orderBy("created_at", "desc")
    .orderBy("id")
    .limit(limit)
    .execute();
}

/** Pengumuman terbaru yang umurnya belum melewati `windowHours`. */
export async function getLatestAnnouncement(
  windowHours: number,
): Promise<PublicNotification | null> {
  const latest = await readDb()
    .selectFrom("notifications")
    .select(PUBLIC_NOTIFICATION_COLUMNS)
    .where(sql<SqlBool>`created_at >= now() - make_interval(hours => ${windowHours})`)
    .orderBy("created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return latest ?? null;
}
