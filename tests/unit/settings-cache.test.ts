import { describe, expect, it, vi } from "vitest";

// Data Cache bertahan lintas deploy: entri yang dibuat versi sebelumnya
// belum mengenal kolom baru dan tetap bisa dilayani setelah pembaruan.
const cached = vi.hoisted(() => ({ row: null as unknown }));

vi.mock("next/cache", () => ({
  unstable_cache: () => async () => cached.row,
}));

vi.mock("@/lib/supabase/public", () => ({
  isSupabaseConfigured: () => true,
  createPublicSupabase: () => {
    throw new Error("Entri cache dipakai, database tidak perlu dibaca.");
  },
}));

import { DEMO_SETTINGS } from "@/lib/data/demo";
import { getSettings } from "@/lib/data/settings";

describe("pengaturan situs dari cache", () => {
  it("entri cache versi lama tetap dinormalkan saat dibaca", async () => {
    const stale: Partial<typeof DEMO_SETTINGS> = { ...DEMO_SETTINGS };
    delete stale.nav_tab;
    cached.row = stale;

    expect((await getSettings()).nav_tab).toBe("blog");
  });
});
