import { sql, type SqlBool } from "kysely";
import { EVENT_DEFAULT_DURATION_MS } from "@/lib/agenda/status";
import { readDb } from "@/lib/db";
import { countRows } from "@/lib/db/count";
import { isUuid } from "@/lib/utils/id";
import { PUBLIC_EVENT_COLUMNS, type PublicEvent } from "../shapes";

/** Acara tanpa jam selesai dianggap berlangsung selama durasi bawaan. */
const ENDS_AT = sql`coalesce(
  ends_at, starts_at + make_interval(secs => ${EVENT_DEFAULT_DURATION_MS / 1000})
)`;

const publishedEvents = () =>
  readDb().selectFrom("events").select(PUBLIC_EVENT_COLUMNS).where("is_published", "=", true);

/** Acara yang belum selesai (termasuk yang sedang berlangsung), terdekat dulu. */
export function getUpcomingEvents(limit: number): Promise<PublicEvent[]> {
  return publishedEvents()
    .where(sql<SqlBool>`${ENDS_AT} >= now()`)
    .orderBy("starts_at")
    .orderBy("id")
    .limit(limit)
    .execute();
}

/** Acara yang sudah lewat, terbaru dulu. */
export function getPastEvents(limit: number): Promise<PublicEvent[]> {
  return publishedEvents()
    .where(sql<SqlBool>`${ENDS_AT} < now()`)
    .orderBy("starts_at", "desc")
    .orderBy("id")
    .limit(limit)
    .execute();
}

export const getPublishedEventCount = () => countRows(publishedEvents());

export async function getEventById(id: string): Promise<PublicEvent | null> {
  if (!isUuid(id)) return null;
  return (await publishedEvents().where("id", "=", id).executeTakeFirst()) ?? null;
}
