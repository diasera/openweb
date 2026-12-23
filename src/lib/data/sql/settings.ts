import { readDb } from "@/lib/db";
import type { SiteSettingsRow } from "@/lib/db/rows";

/** `null` = baris pengaturan terhapus; situs memakai identitas bawaan. */
export async function getSettings(): Promise<SiteSettingsRow | null> {
  const settings = await readDb()
    .selectFrom("site_settings")
    .selectAll()
    .where("id", "=", 1)
    .executeTakeFirst();
  return settings ?? null;
}
