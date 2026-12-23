import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_SETTINGS } from "@/lib/data/demo/content";

/** Cache antar-permintaan tiruan: seperti yang asli, galat tidak pernah tersimpan. */
const saved = vi.hoisted(() => new Map<string, unknown>());
vi.mock("next/cache", () => ({
  unstable_cache:
    (reader: (...args: unknown[]) => Promise<unknown>, [key]: string[]) =>
    async (...args: unknown[]) => {
      if (!saved.has(key)) saved.set(key, await reader(...args));
      return saved.get(key);
    },
}));

const fake = vi.hoisted(() => ({ tracks: vi.fn(), settings: vi.fn() }));
vi.mock("@/lib/data/sql", () => ({
  getPublicMusicTracks: fake.tracks,
  getSettings: fake.settings,
}));

const song = (title: string) => [{ title }];

describe("sumber bacaan publik", () => {
  beforeEach(() => {
    vi.resetModules();
    saved.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DATABASE_URL", "");
    fake.tracks.mockReset().mockResolvedValue(song("Senja"));
    fake.settings.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const useDatabase = () =>
    vi.stubEnv("DATABASE_URL", "postgresql://pemilik:sandi@contoh.id:6543/postgres");

  it("tanpa database: isi contoh, yang tidak pernah disimpan", async () => {
    const { getMembers, getPublicMusicTracks, hasDatabase } = await import("@/lib/data");
    expect(hasDatabase()).toBe(false);
    expect((await getMembers()).length).toBeGreaterThan(0);
    expect(await getPublicMusicTracks()).toEqual([]);
    expect(saved.size).toBe(0);

    // Begitu database dipasang, isi contohnya langsung digantikan.
    useDatabase();
    expect(await getPublicMusicTracks()).toEqual(song("Senja"));
    expect(saved.size).toBe(1);
  });

  it("pengaturan dari simpanan versi sebelumnya tetap dilengkapi saat dibaca", async () => {
    // Simpanan bertahan lintas deploy, jadi belum mengenal kolom baru.
    const stale: Partial<typeof DEMO_SETTINGS> = { ...DEMO_SETTINGS, site_name: "Situs Lama" };
    delete stale.nav_tab;
    saved.set("public-site-settings", stale);

    useDatabase();
    const { getSettings } = await import("@/lib/data");
    expect(await getSettings()).toMatchObject({ site_name: "Situs Lama", nav_tab: "blog" });
    expect(fake.settings).not.toHaveBeenCalled();
  });

  it("bagian opsional yang gagal dibaca kosong sebentar, tidak ikut tersimpan", async () => {
    useDatabase();
    const { getPublicMusicTracks } = await import("@/lib/data");
    fake.tracks.mockRejectedValueOnce(new Error("sambungan putus"));
    expect(await getPublicMusicTracks()).toEqual([]);
    expect(await getPublicMusicTracks()).toEqual(song("Senja"));
  });

  it("pemutar yang memuat ulang playlist tahu bila bacaannya gagal", async () => {
    useDatabase();
    const { GET } = await import("@/app/api/music/route");
    fake.tracks.mockRejectedValueOnce(new Error("sambungan ke 10.0.0.1 putus"));
    const failed = await GET();
    expect(failed.status).toBe(503);
    expect(JSON.stringify(await failed.json())).not.toContain("10.0.0.1");

    const loaded = await GET();
    expect(loaded.status).toBe(200);
    expect(await loaded.json()).toEqual({ tracks: song("Senja") });
  });
});
