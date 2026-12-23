import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createProject, ENGINES, OWNER_PASSWORD, type Project } from "./engines";
import { type Pooler, startPooler } from "./pooler";
import { migrateCommand } from "./terminal";

describe("kesiapan database sebelum situs menyala", () => {
  let project: Project;
  let pooler: Pooler;
  const command = (flag: string, env?: Record<string, string>) =>
    migrateCommand(pooler.url, [flag], env);

  beforeAll(async () => {
    project = await createProject(ENGINES[0]);
    pooler = await startPooler(project);
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await pooler.close();
    await project.close();
  });

  /** Server yang baru dinyalakan: belum tahu apa-apa tentang databasenya. */
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", pooler.url);
  });
  const readMembers = async () => (await import("@/lib/data")).getMembers();

  it("database yang sudah berisi tidak disentuh tanpa diminta, dan akun situs tidak dicoba", async () => {
    await project.session.exec("create table public.milik_orang (id integer)");
    for (const flag of ["--check", "--deploy"]) {
      const { code, stderr } = await command(flag);
      expect([code, stderr]).toEqual([1, expect.stringMatching(/belum pernah disiapkan[\s\S]*--apply/)]);
    }
    expect(pooler.refusedLogins()).toBe(0);
  });

  it("uji coba tidak menyimpan apa pun, dan laporannya tidak mengaku menyimpan", async () => {
    const { code, stdout } = await migrateCommand(pooler.url, []);
    expect([code, stdout]).toEqual([0, expect.stringMatching(/TIDAK ADA yang disimpan/)]);
    expect(stdout).not.toMatch(/dan disimpan/);
    expect((await command("--check")).stderr).toMatch(/belum pernah disiapkan/);
  });

  it("halaman yang tetap dibuka menyebut perintahnya, lalu berhenti mencoba", async () => {
    await expect(readMembers()).rejects.toThrow(/db:migrate -- --apply/);
    const tried = pooler.refusedLogins();
    expect(tried).toBe(1);
    await Promise.all(Array.from({ length: 12 }, () => expect(readMembers()).rejects.toThrow(/db:migrate/)));
    expect(pooler.refusedLogins()).toBe(tried);
  });

  it("build situs yang tayang tidak menyentuhnya selama pengaturannya belum lengkap", async () => {
    const { code, stderr } = await command("--deploy", {
      VERCEL_ENV: "production",
      DATABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "https://proyek.supabase.co",
    });
    expect([code, stderr]).toEqual([1, expect.stringMatching(/DATABASE_URL/)]);
    expect((await command("--check")).code).toBe(1);
  });

  it("database kosong langsung disiapkan: satu baris, lalu jalan", async () => {
    await project.session.exec("drop table public.milik_orang");
    const { code, stdout } = await command("--check");
    expect([code, stdout]).toEqual([0, expect.stringMatching(/dari nol[\s\S]*Rahasia situs[\s\S]*Kedua akun situs bisa masuk/)]);
    expect(await readMembers()).toEqual([]);

    const ready = await command("--check");
    expect([ready.code, ready.stdout.trim(), ready.stderr]).toEqual([0, "Database siap dipakai.", ""]);
  });

  it("pembaruan yang tertunda: server lokal mengingatkan, build menolak, situs yang tayang menerapkan", async () => {
    await project.session.exec("update openweb.applied set checksum = 'versi-lama' where name = '20_access'");
    const pending = expect.stringMatching(/belum diterapkan: 20_access[\s\S]*--apply/);
    const local = await command("--check");
    expect([local.code, local.stdout, local.stderr]).toEqual([0, pending, ""]);
    const build = await command("--deploy");
    expect([build.code, build.stderr]).toEqual([1, pending]);

    expect((await command("--deploy", { VERCEL_ENV: "production" })).code).toBe(0);
    expect((await command("--deploy")).stdout.trim()).toBe("Database siap dipakai.");
  });

  it("sandi yang baru diganti: laptop berhenti dengan petunjuk, situs yang tayang mengikutinya", async () => {
    // Sandi pemiliknya berganti, sedangkan akun situs masih mengikuti yang lama.
    const url = await pooler.setOwnerPassword(`${OWNER_PASSWORD}-baru`);
    for (const flag of ["--check", "--apply"]) {
      const { code, stderr } = await migrateCommand(url, [flag]);
      expect([flag, code, stderr]).toEqual([flag, 1, expect.stringMatching(/--new-password/)]);
    }
    // Yang tayang tetap bisa membuka database memakai alamat lamanya.
    expect(await readMembers()).toEqual([]);

    const deployed = await migrateCommand(url, ["--deploy"], { VERCEL_ENV: "production" });
    expect(deployed.code).toBe(0);
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", url);
    expect(await readMembers()).toEqual([]);

    const again = await pooler.setOwnerPassword(`${OWNER_PASSWORD}-lagi`);
    expect((await migrateCommand(again, ["--apply", "--new-password"])).code).toBe(0);
    expect((await migrateCommand(again, ["--check"])).stdout.trim()).toBe("Database siap dipakai.");
  });

  it("tanpa database tidak ada yang diperiksa: situsnya memakai isi contoh", async () => {
    const demo = { DATABASE_URL: "", NEXT_PUBLIC_SUPABASE_URL: "" };
    for (const flag of ["--check", "--deploy"]) {
      expect(await command(flag, demo)).toMatchObject({ code: 0, stderr: "" });
    }
  });

  it("database yang tidak bisa dihubungi tidak menahan server lokal", async () => {
    const offline = { DATABASE_URL: "postgresql://postgres.x:sandi@127.0.0.1:1/postgres" };
    const local = await command("--check", offline);
    expect([local.code, local.stdout]).toEqual([0, expect.stringMatching(/tidak bisa dihubungi/)]);
    expect((await command("--deploy", offline)).code).toBe(1);
  });
});
