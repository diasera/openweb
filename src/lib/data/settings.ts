import { cache } from "react";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type { SiteSettingsRow } from "@/lib/types/database";
import { normalizeSiteSettings } from "@/lib/site-config";
import { DEMO_SETTINGS } from "./demo";
import { unwrap } from "./read";

/**
 * Pengaturan situs (singleton id=1). Di-dedupe per request via React cache()
 * karena root layout dan halaman sama-sama membacanya.
 */
export const getSettings = cache(async (): Promise<SiteSettingsRow> => {
  if (!isSupabaseConfigured()) return DEMO_SETTINGS;
  const data = unwrap(
    "settings",
    await createPublicSupabase()
      .from("site_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
  );
  // Baris singleton hilang = schema.sql belum dijalankan; identitas default netral.
  return normalizeSiteSettings(data ?? DEMO_SETTINGS);
});
