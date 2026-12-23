import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({ readSecrets: vi.fn(), saveSecret: vi.fn() }));
vi.mock("@/lib/store/secrets", () => database);

const PUSH = { publicKey: "publik", privateKey: "pribadi" };
const text = (key: Uint8Array) => new TextDecoder().decode(key);

describe("rahasia situs", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["Date"] });
    for (const name of [
      "AUTH_SECRET",
      "SUPABASE_SECRET_KEY",
      "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
      "VAPID_PRIVATE_KEY",
    ]) {
      vi.stubEnv(name, "");
    }
    database.readSecrets
      .mockReset()
      .mockResolvedValue({ session: "acak", push: JSON.stringify(PUSH), storage: "sb_secret_panel" });
    database.saveSecret.mockReset().mockResolvedValue(undefined);
    return () => {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    };
  });
  const load = () => import("@/lib/secrets");

  it("dibaca dari database sekali untuk semuanya, lalu disegarkan berkala", async () => {
    const secrets = await load();
    expect(text(await secrets.signingKey())).toBe("acak");
    expect(await secrets.storageKey()).toBe("sb_secret_panel");
    expect(await secrets.storageKeySource()).toBe("panel");
    expect(await secrets.pushKeys()).toEqual(PUSH);
    expect(database.readSecrets).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 5 * 60_000);
    await secrets.signingKey();
    expect(database.readSecrets).toHaveBeenCalledTimes(2);
  });

  it("nilai di environment didahulukan, tanpa menyentuh database", async () => {
    vi.stubEnv("AUTH_SECRET", "rahasia-environment-minimal-32-karakter");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_environment");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", " publik-env ");
    vi.stubEnv("VAPID_PRIVATE_KEY", "pribadi-env");
    const secrets = await load();
    expect(text(await secrets.signingKey())).toBe("rahasia-environment-minimal-32-karakter");
    expect(await secrets.storageKey()).toBe("sb_secret_environment");
    expect(await secrets.storageKeySource()).toBe("environment");
    expect(await secrets.pushKeys()).toEqual({ publicKey: "publik-env", privateKey: "pribadi-env" });
    expect(database.readSecrets).not.toHaveBeenCalled();
  });

  it.each(["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"])(
    "hanya %s yang terisi: pasangan dari database yang dipakai, bukan campurannya",
    async (name) => {
      vi.stubEnv(name, "separuh");
      expect(await (await load()).pushKeys()).toEqual(PUSH);
    },
  );

  it("kunci yang baru dipasang di panel langsung dipakai", async () => {
    database.readSecrets.mockResolvedValueOnce({ session: "acak" });
    const secrets = await load();
    expect(await secrets.storageKey()).toBeNull();
    expect(await secrets.storageKeySource()).toBeNull();
    await secrets.saveStorageKey("sb_secret_panel");
    expect(database.saveSecret).toHaveBeenCalledWith("storage", "sb_secret_panel");
    expect(await secrets.storageKey()).toBe("sb_secret_panel");
  });

  it("server lain mengetahuinya beberapa detik kemudian", async () => {
    database.readSecrets.mockResolvedValueOnce({ session: "acak" });
    const secrets = await load();
    expect(await secrets.storageKey()).toBeNull();
    vi.setSystemTime(Date.now() + 5_000);
    expect(await secrets.storageKey()).toBe("sb_secret_panel");
  });

  it("database yang sempat gagal ditanya lagi, dan yang belum disiapkan disebutkan caranya", async () => {
    database.readSecrets.mockRejectedValueOnce(new Error("putus"));
    const secrets = await load();
    await expect(secrets.signingKey()).rejects.toThrow("putus");
    expect(text(await secrets.signingKey())).toBe("acak");

    vi.resetModules();
    database.readSecrets.mockResolvedValue({});
    await expect((await load()).signingKey()).rejects.toThrow(/db:migrate -- --apply/);
  });
});
