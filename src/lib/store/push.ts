import { writeDb } from "@/lib/db";
import type { PushSubscriptionRow } from "@/lib/db/rows";
import { transaction } from "./job";

const MAX_DEVICES_PER_VISITOR = 5;

export type PushDevice = Pick<PushSubscriptionRow, "endpoint" | "p256dh" | "auth">;

/**
 * Simpan perangkat push. Alamat yang sama berarti peramban yang sama kembali,
 * jadi diikat ulang ke pengunjungnya yang sekarang. Perangkat terlama dilepas
 * bila melebihi batas, tetapi tidak pernah yang baru saja didaftarkan.
 */
export function savePushDevice(
  visitorId: string,
  { endpoint, ...keys }: PushDevice,
  userAgent: string | null,
): Promise<void> {
  const owner = { ...keys, visitor_id: visitorId, user_agent: userAgent };
  return transaction(async (change) => {
    await change
      .insertInto("push_subscriptions")
      .values({ endpoint, ...owner })
      .onConflict((conflict) => conflict.column("endpoint").doUpdateSet(owner))
      .execute();
    const others = change
      .selectFrom("push_subscriptions")
      .select("id")
      .where("visitor_id", "=", visitorId)
      .where("endpoint", "!=", endpoint)
      .orderBy("created_at", "desc")
      .orderBy("id")
      .offset(MAX_DEVICES_PER_VISITOR - 1);
    await change.deleteFrom("push_subscriptions").where("id", "in", others).execute();
  });
}

/** Semua perangkat aktif, untuk pengiriman notifikasi massal. */
export const getPushDevices = (): Promise<PushDevice[]> =>
  writeDb()
    .selectFrom("push_subscriptions")
    .select(["endpoint", "p256dh", "auth"])
    .orderBy("id")
    .execute();

/** Lepas perangkat yang alamatnya sudah mati. */
export async function removePushDevices(endpoints: readonly string[]): Promise<void> {
  if (endpoints.length === 0) return;
  await writeDb().deleteFrom("push_subscriptions").where("endpoint", "in", endpoints).execute();
}
