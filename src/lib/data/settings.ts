import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type { SiteSettingsRow } from "@/lib/types/database";
import { normalizeSiteSettings } from "@/lib/site-config";
import { DEMO_SETTINGS } from "./demo";
import { unwrap } from "./read";

const readCachedSettings = unstable_cache(
  async (): Promise<SiteSettingsRow> => {
    const data = unwrap(
      "settings",
      await createPublicSupabase()
        .from("site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle(),
    );
    // Baris singleton hilang = schema.sql belum dijalankan; identitas default netral.
    return data ?? DEMO_SETTINGS;
  },
  ["public-site-settings"],
  { revalidate: 120, tags: ["settings"] },
);

/**
 * Pengaturan situs (singleton id=1). Di-dedupe per request via React cache()
 * dan lintas-request via unstable_cache (disegarkan instan saat admin menyimpan Setting).
 * Normalisasi berjalan setelah cache dibaca: entri lama dari versi sebelumnya
 * (Data Cache bertahan lintas deploy) tetap mendapat nilai bawaan kolom baru.
 */
export const getSettings = cache(async (): Promise<SiteSettingsRow> => {
  if (!isSupabaseConfigured()) return DEMO_SETTINGS;
  return normalizeSiteSettings(await readCachedSettings());
});
