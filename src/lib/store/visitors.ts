import { sql } from "kysely";
import type { Sender } from "@/lib/utils/request";
import { type Change, orGone, transaction } from "./job";
import { type Quota, takeQuotas } from "./limits";
import { senderColumns } from "./senders";

/** Seorang pengunjung beserta peramban yang sedang dipakainya. */
export interface Visitor extends Sender {
  visitorId: string;
}

/** Simpan peramban terbaru; keterangan yang tidak terbaca tidak menghapus yang lama. */
const latest = (column: "device" | "ip_address" | "user_agent") =>
  sql<string | null>`coalesce(excluded.${sql.ref(column)}, visitors.${sql.ref(column)})`;
const LATEST_SENDER = {
  ip_address: latest("ip_address"),
  user_agent: latest("user_agent"),
  device: latest("device"),
};

const removeDevices = (change: Change, visitorId: string) =>
  change.deleteFrom("push_subscriptions").where("visitor_id", "=", visitorId).execute();

/**
 * Catat kunjungan. Kuota dipakai berurutan: pengunjung yang kuotanya habis
 * tidak ikut menghabiskan kuota jaringan yang dipakai bersama.
 */
export function recordVisit(visitor: Visitor, quotas: readonly Quota[]): Promise<void> {
  return transaction(async (change) => {
    for (const quota of quotas) {
      if ((await takeQuotas([quota], change)) > 0) return;
    }
    await change
      .insertInto("visitors")
      .values({ visitor_id: visitor.visitorId, ...senderColumns(visitor) })
      .onConflict((conflict) =>
        conflict.column("visitor_id").doUpdateSet({
          ...LATEST_SENDER,
          visit_count: sql`visitors.visit_count + 1`,
          last_seen_at: sql`now()`,
        }),
      )
      .execute();
  });
}

/** Lonceng yang dimatikan sekaligus melepas semua perangkat push pengunjungnya. */
export function setBell(visitor: Visitor, enabled: boolean): Promise<void> {
  const bell = { notifications_enabled: enabled };
  return transaction(async (change) => {
    await change
      .insertInto("visitors")
      .values({ visitor_id: visitor.visitorId, ...senderColumns(visitor), ...bell })
      .onConflict((conflict) =>
        conflict.column("visitor_id").doUpdateSet({ ...LATEST_SENDER, ...bell }),
      )
      .execute();
    if (!enabled) await removeDevices(change, visitor.visitorId);
  });
}

/** Hapus catatan seorang pengunjung beserta perangkat push-nya. */
export function deleteVisitor(id: string): Promise<void> {
  return transaction(async (change) => {
    const { visitor_id: visitorId } = await change
      .deleteFrom("visitors")
      .where("id", "=", id)
      .returning("visitor_id")
      .executeTakeFirstOrThrow(orGone());
    await removeDevices(change, visitorId);
  });
}
