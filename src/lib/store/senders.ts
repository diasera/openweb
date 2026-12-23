import { writeDb } from "@/lib/db";
import type { Sender } from "@/lib/utils/request";
import { asJson, type Change, orGone, Rejected, transaction } from "./job";

/** Kolom pengirim yang sama di komentar, pesan, dan catatan pengunjung. */
export const senderColumns = ({ ip, userAgent, device }: Sender) => ({
  ip_address: ip,
  user_agent: userAgent,
  device: asJson(device),
});

/** Alamat IP pengirim sebuah baris; yang lama sudah dianonimkan otomatis. */
export async function senderIp(
  change: Change,
  table: "comments" | "media" | "messages" | "visitors",
  id: string,
  unavailable: string,
): Promise<string> {
  const { ip_address: ip } = await change
    .selectFrom(table)
    .select("ip_address")
    .where("id", "=", id)
    .executeTakeFirstOrThrow(orGone());
  if (!ip) throw new Rejected(unavailable);
  return ip;
}

/** Blokir interaksi publik dari sebuah IP; akses baca tidak ikut diblokir. */
export async function blockIp(
  change: Change,
  ip: string,
  { reason, adminId }: { reason: string; adminId: string },
): Promise<void> {
  const ban = { reason, created_by: adminId };
  await change
    .insertInto("banned_ips")
    .values({ ip_address: ip, ...ban })
    .onConflict((conflict) => conflict.column("ip_address").doUpdateSet(ban))
    .execute();
}

/** Blokir atau buka blokir IP seorang pengunjung dari menu Pengunjung. */
export function setVisitorBlocked(
  visitorId: string,
  blocked: boolean,
  adminId: string,
): Promise<void> {
  return transaction(async (change) => {
    const ip = await senderIp(change, "visitors", visitorId, "IP pengunjung tidak tersedia.");
    if (blocked) {
      const reason = "Diblokir dari interaksi publik melalui menu Pengunjung";
      await blockIp(change, ip, { reason, adminId });
    } else {
      await change.deleteFrom("banned_ips").where("ip_address", "=", ip).execute();
    }
  });
}

/** Buka blokir dari daftarnya, termasuk IP yang tidak punya riwayat kunjungan. */
export async function unblockIp(id: string): Promise<void> {
  await writeDb()
    .deleteFrom("banned_ips")
    .where("id", "=", id)
    .returning("id")
    .executeTakeFirstOrThrow(orGone());
}
