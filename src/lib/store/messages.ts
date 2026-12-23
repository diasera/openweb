import { writeDb } from "@/lib/db";
import type { Sender } from "@/lib/utils/request";
import { orGone, Rejected, transaction } from "./job";
import { blockIp, senderColumns, senderIp } from "./senders";

/** Simpan pesan anonim; lagu yang dilampirkan harus masih terbuka untuk umum. */
export function addMessage(
  content: string,
  trackId: string | null,
  sender: Sender,
): Promise<void> {
  return transaction(async (change) => {
    if (trackId) {
      await change
        .selectFrom("music_tracks")
        .select("id")
        .where("id", "=", trackId)
        .where("is_active", "=", true)
        .executeTakeFirstOrThrow(() => new Rejected("Lagu yang dipilih sudah tidak aktif.", 400));
    }
    await change
      .insertInto("messages")
      .values({ content, ...senderColumns(sender) })
      .execute();
  });
}

export interface MessageLike {
  likes: number;
  /** `false` = pengunjung ini sudah pernah menyukainya. */
  newlyLiked: boolean;
  isPinned: boolean;
}

/** Satu suka per pengunjung per pesan. */
export function likeMessage(id: string, visitorId: string): Promise<MessageLike> {
  const notFound = "Pesan tidak ditemukan";
  return transaction(async (change) => {
    const message = await change
      .selectFrom("messages")
      .select(["likes", "is_pinned"])
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirstOrThrow(orGone(notFound));
    const liked = await change
      .insertInto("message_likes")
      .values({ message_id: id, visitor_id: visitorId })
      .onConflict((conflict) => conflict.doNothing())
      .returning("message_id")
      .executeTakeFirst();
    if (!liked) return { likes: message.likes, newlyLiked: false, isPinned: message.is_pinned };
    const likes = message.likes + 1;
    await change.updateTable("messages").set({ likes }).where("id", "=", id).execute();
    return { likes, newlyLiked: true, isPinned: message.is_pinned };
  });
}

async function updateMessage(
  id: string,
  patch: { is_pinned?: boolean; is_read?: boolean },
): Promise<void> {
  await writeDb()
    .updateTable("messages")
    .set(patch)
    .where("id", "=", id)
    .returning("id")
    .executeTakeFirstOrThrow(orGone());
}

/** Pesan yang disematkan ke beranda sudah pasti dibaca admin. */
export const setMessagePinned = (id: string, pinned: boolean) =>
  updateMessage(id, pinned ? { is_pinned: true, is_read: true } : { is_pinned: false });

export const setMessageRead = (id: string, read: boolean) => updateMessage(id, { is_read: read });

export async function markAllMessagesRead(): Promise<void> {
  await writeDb()
    .updateTable("messages")
    .set({ is_read: true })
    .where("is_read", "=", false)
    .execute();
}

export async function deleteMessage(id: string): Promise<void> {
  await writeDb()
    .deleteFrom("messages")
    .where("id", "=", id)
    .returning("id")
    .executeTakeFirstOrThrow(orGone());
}

/** Blokir IP pengirim sekaligus hapus semua pesan dari IP itu. */
export function banMessageSender(id: string, adminId: string): Promise<void> {
  return transaction(async (change) => {
    const ip = await senderIp(change, "messages", id, "IP pengirim tidak tersedia.");
    await blockIp(change, ip, { reason: "Diblokir dari pesan anonim", adminId });
    await change.deleteFrom("messages").where("ip_address", "=", ip).execute();
  });
}
