import { sql } from "kysely";
import { transaction } from "./job";

/** Tabel yang menyimpan keterangan pengirim, beserta tanggal yang menentukan masanya. */
const SENDER_TABLES = [
  { table: "visitors", date: "last_seen_at" },
  { table: "comments", date: "created_at" },
  { table: "messages", date: "created_at" },
];

/**
 * Lupakan data teknis yang sudah lewat masanya: IP dan keterangan peramban
 * dianonimkan, sedangkan catatan yang tidak dibutuhkan lagi dihapus.
 */
export function applyDataRetention(days: number): Promise<void> {
  return transaction(async (change) => {
    const cutoff = sql<string>`now() - make_interval(days => ${days})`;
    await change
      .deleteFrom("rate_limits")
      .where("reset_at", "<", sql<string>`now() - interval '1 day'`)
      .execute();
    // Pengunjung yang masih berlangganan lonceng tetap dikenali, tanpa IP-nya.
    await change
      .deleteFrom("visitors")
      .where("last_seen_at", "<", cutoff)
      .where("notifications_enabled", "=", false)
      .execute();
    await change
      .updateTable("media")
      .set({ ip_address: null })
      .where("created_at", "<", cutoff)
      .where("ip_address", "is not", null)
      .execute();
    for (const { table, date } of SENDER_TABLES) {
      await sql`
        update ${sql.table(table)} set ip_address = null, user_agent = null, device = null
        where ${sql.ref(date)} < ${cutoff} and num_nonnulls(ip_address, user_agent, device) > 0
      `.execute(change);
    }
    await change
      .updateTable("push_subscriptions")
      .set({ user_agent: null })
      .where("created_at", "<", cutoff)
      .where("user_agent", "is not", null)
      .execute();
    await change
      .deleteFrom("push_subscriptions")
      .where("created_at", "<", cutoff)
      .where("visitor_id", "not in", (eb) => eb.selectFrom("visitors").select("visitor_id"))
      .execute();
    await change.deleteFrom("banned_ips").where("created_at", "<", cutoff).execute();
  });
}
