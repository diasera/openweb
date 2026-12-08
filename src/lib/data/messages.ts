import { isSupabaseConfigured } from "@/lib/supabase/public";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { MessageRow } from "@/lib/types/database";
import { DEMO_MESSAGES } from "./demo";
import { optionalRead, unwrap, unwrapCount } from "./read";

/** Pesan versi publik: hanya kolom aman (tanpa IP/device/user_agent). */
export type PublicMessage = Pick<
  MessageRow,
  "id" | "content" | "likes" | "created_at"
>;

export type PublicMessageListOptions = {
  limit?: number;
  offset?: number;
  pinnedOnly?: boolean;
};

/**
 * Pesan anonim untuk publik. Service role hanya memilih kolom aman;
 * IP/device/user_agent tidak pernah dikirim ke browser. Homepage dapat
 * meminta hanya pesan yang dipin melalui opsi yang sama.
 */
export async function getPublicMessages({
  limit = 60,
  offset = 0,
  pinnedOnly = false,
}: PublicMessageListOptions = {}): Promise<PublicMessage[]> {
  if (!isSupabaseConfigured()) {
    const messages = DEMO_MESSAGES
      .filter((message) => !pinnedOnly || message.is_pinned)
      .toSorted(
        (a, b) =>
          Number(b.is_pinned) - Number(a.is_pinned) ||
          Date.parse(b.created_at) - Date.parse(a.created_at),
      );
    return messages.slice(offset, offset + limit);
  }
  let query = createAdminSupabase()
    .from("messages")
    .select("id, content, likes, created_at");
  if (pinnedOnly) query = query.eq("is_pinned", true);
  const data = unwrap(
    "messages",
    await query
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1),
  );
  return data ?? [];
}

/** Jumlah total pesan anonim tanpa menarik teks pesan (untuk ringkasan /tentang). */
export async function getPublicMessageCount(): Promise<number> {
  if (!isSupabaseConfigured()) return DEMO_MESSAGES.length;
  return optionalRead(
    "messages-count",
    async () =>
      unwrapCount(
        "messages-count",
        await createAdminSupabase()
          .from("messages")
          .select("id", { count: "exact", head: true }),
      ),
    0,
  );
}
