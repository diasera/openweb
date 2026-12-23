import { readDb } from "@/lib/db";
import { emptyReactionCounts, type ReactionTargetKind } from "@/lib/reactions";
import { isUuid } from "@/lib/utils/id";
import type { ContentReactions } from "../shapes";

/** Hanya konten yang tayang yang reaksinya terbaca (aturan baris database). */
export async function getContentReactions(
  kind: ReactionTargetKind,
  targetId: string,
): Promise<ContentReactions> {
  const counts = emptyReactionCounts();
  if (!isUuid(targetId)) return { available: false, demo: false, counts };
  const rows = await readDb()
    .selectFrom("content_reactions")
    .select("emoji")
    .select((eb) => eb.fn.countAll<number>().as("total"))
    .where(kind === "media" ? "media_id" : "blog_post_id", "=", targetId)
    .groupBy("emoji")
    .execute();
  for (const row of rows) counts[row.emoji] = row.total;
  return { available: true, demo: false, counts };
}
