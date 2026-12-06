import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import { isUuid } from "@/lib/utils/id";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import {
  emptyReactionCounts,
  isReactionKey,
  type ReactionCounts,
  type ReactionTargetKind,
} from "@/lib/reactions";
import { optionalRead } from "./read";

export interface ContentReactionsResult {
  available: boolean;
  demo: boolean;
  counts: ReactionCounts;
}

function demoReactionCounts(seed: string): ReactionCounts {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 997;
  }
  return {
    heart: 3 + (hash % 7),
    fire: 1 + ((hash >> 2) % 5),
    clap: (hash >> 4) % 4,
    laugh: (hash >> 5) % 3,
    wow: 1 + ((hash >> 3) % 3),
  };
}

/**
 * Hitungan reaksi emoji cepat untuk pin galeri atau artikel blog.
 * Berdegradasi anggun (`available: false`) sebelum `schema.sql` terbaru dijalankan.
 */
export async function getContentReactions(
  kind: ReactionTargetKind,
  targetId: string,
): Promise<ContentReactionsResult> {
  if (!isSupabaseConfigured()) {
    return { available: true, demo: true, counts: demoReactionCounts(targetId) };
  }
  if (!isUuid(targetId)) {
    return { available: false, demo: false, counts: emptyReactionCounts() };
  }
  return optionalRead<ContentReactionsResult>(
    "content-reactions",
    async () => {
      const { data, error } = await createPublicSupabase().rpc(
        "get_reaction_counts",
        { p_target_kind: kind, p_target_id: targetId },
      );
      if (error) {
        if (isSchemaOutdatedError(error)) {
          return { available: false, demo: false, counts: emptyReactionCounts() };
        }
        throw error;
      }
      const counts = emptyReactionCounts();
      for (const row of data ?? []) {
        if (isReactionKey(row.emoji)) {
          counts[row.emoji] = Number(row.total) || 0;
        }
      }
      return { available: true, demo: false, counts };
    },
    { available: false, demo: false, counts: emptyReactionCounts() },
  );
}
