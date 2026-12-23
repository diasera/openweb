import { sql } from "kysely";
import { writeDb } from "@/lib/db";
import type { PublicComment } from "@/lib/data/shapes";
import type { Sender } from "@/lib/utils/request";
import { gone, orGone, Rejected, rejecting, transaction } from "./job";
import { blockIp, senderColumns, senderIp } from "./senders";

const PIN_GONE = "Media tidak ditemukan";

/**
 * Tambah komentar pada Pin yang tayang dan menerima komentar. Syaratnya
 * diperiksa di perintah yang sama dengan penyimpanannya.
 */
export async function addComment(
  comment: { mediaId: string; content: string; authorName: string | null },
  sender: Sender,
): Promise<PublicComment> {
  const { ip_address: ip, user_agent: userAgent, device } = senderColumns(sender);
  const added = await rejecting({ missing: PIN_GONE }, () =>
    writeDb()
      .insertInto("comments")
      .columns(["media_id", "content", "author_name", "ip_address", "user_agent", "device"])
      .expression((eb) =>
        eb
          .selectFrom("media")
          .select([
            "id",
            sql<string>`${comment.content}::text`.as("content"),
            sql<string | null>`${comment.authorName}::text`.as("author_name"),
            sql<string | null>`${ip}::text`.as("ip_address"),
            sql<string | null>`${userAgent}::text`.as("user_agent"),
            sql<string | null>`${device}::jsonb`.as("device"),
          ])
          .where("id", "=", comment.mediaId)
          .where("status", "=", "approved")
          .where("allow_comments", "=", true),
      )
      .returning(["id", "author_name", "content", "created_at"])
      .executeTakeFirst(),
  );
  if (added) return added;

  const visible = await writeDb()
    .selectFrom("media")
    .select("id")
    .where("id", "=", comment.mediaId)
    .where("status", "=", "approved")
    .executeTakeFirst();
  throw visible
    ? new Rejected("Komentar dinonaktifkan untuk media ini", 403)
    : gone(PIN_GONE);
}

/** Hapus komentar; yang dikembalikan Pin tempatnya, untuk menyegarkan halamannya. */
export async function deleteComment(id: string): Promise<string> {
  const { media_id: mediaId } = await writeDb()
    .deleteFrom("comments")
    .where("id", "=", id)
    .returning("media_id")
    .executeTakeFirstOrThrow(orGone());
  return mediaId;
}

/** Blokir IP penulis sekaligus hapus semua komentar dari IP itu. */
export function banCommentAuthor(id: string, adminId: string): Promise<string[]> {
  return transaction(async (change) => {
    const ip = await senderIp(change, "comments", id, "IP penulis tidak tersedia.");
    await blockIp(change, ip, { reason: "Diblokir dari moderasi komentar", adminId });
    const removed = await change
      .deleteFrom("comments")
      .where("ip_address", "=", ip)
      .returning("media_id")
      .execute();
    return removed.map((comment) => comment.media_id);
  });
}
