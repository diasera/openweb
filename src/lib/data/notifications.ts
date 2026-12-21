import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import { DEMO_NOTIFICATIONS } from "./demo";
import { optionalRead, unwrap } from "./read";

export async function getNotifications(limit = 30) {
  if (!isSupabaseConfigured()) return DEMO_NOTIFICATIONS.slice(0, limit);
  const data = unwrap(
    "notifications",
    await createPublicSupabase()
      .from("notifications")
      .select("id, title, body, url, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  return data ?? [];
}

const readCachedLatestAnnouncement = unstable_cache(
  async (windowHours: number) => {
    const cutoff = Date.now() - windowHours * 3_600_000;
    return optionalRead(
      "latest-announcement",
      async () => {
        const data = unwrap(
          "latest-announcement",
          await createPublicSupabase()
            .from("notifications")
            .select("id, title, body, url, created_at")
            .gte("created_at", new Date(cutoff).toISOString())
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        );
        return data ?? null;
      },
      null,
    );
  },
  ["public-latest-announcement"],
  { revalidate: 60, tags: ["notifications"] },
);

/**
 * Pengumuman terbaru dalam jendela waktu (bawaan 72 jam) untuk aktivitas langsung
 * Kapsul Atas. Di-cache lintas request & disegarkan instan saat admin mengirim notifikasi.
 */
export const getLatestAnnouncement = cache(async (windowHours = 72) => {
  if (!isSupabaseConfigured()) {
    const cutoff = Date.now() - windowHours * 3_600_000;
    const latest = DEMO_NOTIFICATIONS[0];
    if (!latest) return null;
    return Date.parse(latest.created_at) >= cutoff ? latest : null;
  }
  return readCachedLatestAnnouncement(windowHours);
});
