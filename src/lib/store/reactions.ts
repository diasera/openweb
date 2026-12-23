import { countRows } from "@/lib/db/count";
import type { ReactionKey, ReactionTargetKind } from "@/lib/reactions";
import { type Change, orGone, transaction } from "./job";

/** Konten yang tayang, beserta slug artikelnya untuk menyegarkan halamannya. */
async function visibleTarget(
  change: Change,
  kind: ReactionTargetKind,
  id: string,
): Promise<{ slug: string | null }> {
  const notFound = orGone("Konten tidak ditemukan");
  if (kind === "blog") {
    return change
      .selectFrom("blog_posts")
      .select("slug")
      .where("id", "=", id)
      .where("status", "=", "published")
      .forKeyShare()
      .executeTakeFirstOrThrow(notFound);
  }
  await change
    .selectFrom("media")
    .select("id")
    .where("id", "=", id)
    .where("status", "=", "approved")
    .forKeyShare()
    .executeTakeFirstOrThrow(notFound);
  return { slug: null };
}

export interface ReactionToggle {
  active: boolean;
  total: number;
  slug: string | null;
}

/** Pasang atau cabut satu reaksi pengunjung; paling banyak satu per jenis. */
export function toggleReaction(
  target: { kind: ReactionTargetKind; id: string },
  visitorId: string,
  emoji: ReactionKey,
): Promise<ReactionToggle> {
  const column = target.kind === "media" ? "media_id" : "blog_post_id";
  return transaction(async (change) => {
    const { slug } = await visibleTarget(change, target.kind, target.id);
    const removed = await change
      .deleteFrom("content_reactions")
      .where(column, "=", target.id)
      .where("visitor_id", "=", visitorId)
      .where("emoji", "=", emoji)
      .returning("id")
      .executeTakeFirst();
    if (!removed) {
      await change
        .insertInto("content_reactions")
        .values({ [column]: target.id, visitor_id: visitorId, emoji })
        .onConflict((conflict) => conflict.doNothing())
        .execute();
    }
    const total = await countRows(
      change
        .selectFrom("content_reactions")
        .where(column, "=", target.id)
        .where("emoji", "=", emoji),
    );
    return { active: !removed, total, slug };
  });
}
