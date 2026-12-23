import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { databaseUrl } from "@/lib/db/connection.mts";
import { checkSetup } from "@/lib/setup.mts";

const DATABASE_URL = "postgresql://postgres.proyek:sandi-contoh@aws-0-contoh.pooler.supabase.com:5432/postgres";
const NAMES = [
  "DATABASE_URL",
  "POSTGRES_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "AUTH_SECRET",
] as const;
type Settings = Partial<Record<(typeof NAMES)[number], string>>;

/** Isi contohnya persis seperti yang disalin pengguna baru. */
const EXAMPLES: Settings = Object.fromEntries(
  [...readFileSync(".env.example", "utf8").matchAll(/^(\w+)=(.+?)\r?$/gm)].map(([, name, value]) => [
    name,
    value,
  ]),
);

const checkWith = (settings: Settings) => {
  for (const name of NAMES) vi.stubEnv(name, settings[name] ?? "");
  return checkSetup();
};

describe("kelengkapan pengaturan situs", () => {
  beforeEach(() => () => void vi.unstubAllEnvs());

  it("cukup satu baris: alamat database, sisanya mengikuti", () => {
    expect(Object.keys(EXAMPLES)).toEqual(["DATABASE_URL"]);
    expect(checkWith({ DATABASE_URL })).toBe("database");
    expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://proyek.supabase.co");
  });

  it("deploy sekali klik: semuanya dipasang integrasi Supabase di Vercel", () => {
    const integration = {
      POSTGRES_URL: `${DATABASE_URL.replace(":5432/", ":6543/")}?sslmode=require&supa=base-pooler.x`,
      NEXT_PUBLIC_SUPABASE_URL: "https://proyek.supabase.co",
      SUPABASE_SECRET_KEY: "sb_secret_contoh",
    };
    expect(checkWith(integration)).toBe("database");
    expect(databaseUrl()).toBe(integration.POSTGRES_URL);
    // Yang diisi sendiri selalu didahulukan.
    expect(checkWith({ ...integration, DATABASE_URL })).toBe("database");
    expect(databaseUrl()).toBe(DATABASE_URL);
  });

  it("kosong atau masih contoh: isi demo", () => {
    expect(checkWith({})).toBe("demo");
    expect(checkWith(EXAMPLES)).toBe("demo");
    // Salinan contoh dari versi sebelumnya.
    expect(
      checkWith({
        NEXT_PUBLIC_SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
        AUTH_SECRET: "ganti-dengan-string-acak-minimal-32-karakter",
      }),
    ).toBe("demo");
  });

  it("situs dari versi lama tidak diam-diam tayang dengan isi demo", () => {
    expect(() => checkWith({ NEXT_PUBLIC_SUPABASE_URL: "https://proyek.supabase.co" })).toThrow(/DATABASE_URL/);
  });

  it("alamat penyimpanan sendiri didahulukan, dan wajib bila databasenya bukan di Supabase", () => {
    const custom = "https://berkas.situs.id";
    expect(checkWith({ DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL: custom })).toBe("database");
    expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toBe(custom);
    const elsewhere = "postgresql://pemilik:sandi@db.contoh.id/situs";
    expect(() => checkWith({ DATABASE_URL: elsewhere })).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(checkWith({ DATABASE_URL: elsewhere, NEXT_PUBLIC_SUPABASE_URL: custom })).toBe("database");
  });

  it.each<[keyof Settings, string, RegExp]>([
    ["AUTH_SECRET", "pendek", /AUTH_SECRET/],
    ["DATABASE_URL", "postgresql://postgres.x:[sandi-rahasia]@host:6543/postgres", /kurung siku/],
    ["NEXT_PUBLIC_SUPABASE_URL", "bukan alamat", /NEXT_PUBLIC_SUPABASE_URL/],
    ["SUPABASE_SECRET_KEY", "sb_publishable_jangan-bocor", /sb_secret_/],
    ["SUPABASE_SECRET_KEY", "eyJhbGciOi.jangan-bocor.lama", /sb_secret_/],
  ])("%s yang salah isi disebut namanya, bukan isinya", (name, value, reason) => {
    let message = "";
    try {
      checkWith({ DATABASE_URL, [name]: value });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(reason);
    expect(message).not.toMatch(/sandi-rahasia|jangan-bocor/);
  });
});
