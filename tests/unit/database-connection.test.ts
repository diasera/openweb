import { createHash, createHmac, X509Certificate } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  accountConnection,
  accountPassword,
  accountVerifier,
  isAccountVerifier,
  isDatabaseUrlSet,
  parseDatabaseUrl,
  scramVerifier,
  supabaseProjectUrl,
} from "@/lib/db/connection.mts";
import { SUPABASE_ROOT_CA } from "@/lib/db/supabase-ca.mts";

const HOST = "aws-0-contoh.pooler.supabase.com";

function messageOf(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("seharusnya ditolak");
}

describe("DATABASE_URL", () => {
  it("alamat Transaction pooler dibaca utuh dan sertifikat servernya diperiksa", () => {
    expect(parseDatabaseUrl(`postgresql://postgres.proyek:sandi@${HOST}:6543/postgres`)).toEqual({
      host: HOST,
      port: 6543,
      database: "postgres",
      user: "postgres.proyek",
      password: "sandi",
      ssl: { rejectUnauthorized: true, ca: SUPABASE_ROOT_CA },
    });
  });

  it.each([
    ["ditulis apa adanya", "p@s/s#w?o:rd%!"],
    ["berisi @ di akhir", "sandi@"],
    ["dalam bentuk persen", encodeURIComponent("p@s/s#w?o:rd%!")],
  ])("sandi %s tetap terbaca benar", (_, written) => {
    const { password, host } = parseDatabaseUrl(`postgres://postgres.x:${written}@${HOST}:6543/postgres`);
    expect(password).toBe(written.startsWith("p") ? "p@s/s#w?o:rd%!" : "sandi@");
    expect(host).toBe(HOST);
  });

  it("spasi atau baris baru yang ikut tersalin diabaikan", () => {
    expect(parseDatabaseUrl(`  postgresql://postgres.x:sandi@${HOST}:6543/postgres\n`).port).toBe(6543);
  });

  it.each(["[YOUR-DATABASE-PASSWORD]", "[sandi-asli-tapi-kurungnya-tertinggal]"])(
    "sandi yang masih berkurung siku ditolak tanpa menyebut isinya",
    (password) => {
      const message = messageOf(() =>
        parseDatabaseUrl(`postgresql://postgres.x:${password}@${HOST}:6543/postgres`),
      );
      expect(message).toMatch(/kurung siku/);
      expect(message).not.toContain(password);
    },
  );

  it("alamat yang salah bentuk ditolak tanpa menyebut sandinya", () => {
    const message = messageOf(() => parseDatabaseUrl(`https://postgres:rahasia-sekali@${HOST}`));
    expect(message).toMatch(/pooler/);
    expect(message).not.toContain("rahasia-sekali");
  });

  it("alamat kosong atau contoh berarti situs berjalan tanpa database", () => {
    const example = `postgresql://postgres.YOUR-PROJECT-REF:[YOUR-DATABASE-PASSWORD]@${HOST}:5432/postgres`;
    expect([undefined, "", "  ", example].map(isDatabaseUrlSet)).toEqual([false, false, false, false]);
    expect(isDatabaseUrlSet(`postgresql://postgres.x:your-secret_1@${HOST}:6543/postgres`)).toBe(true);
    // Alamatnya sudah asli dan tinggal sandinya: jangan diam-diam menjadi mode demo.
    const unfinished = `postgresql://postgres.x:[YOUR-DATABASE-PASSWORD]@${HOST}:5432/postgres`;
    expect(isDatabaseUrlSet(unfinished)).toBe(true);
    expect(messageOf(() => parseDatabaseUrl(unfinished))).toMatch(/kurung siku/);
  });

  it("alamat proyek penyimpanan berkas dibaca dari sana juga", () => {
    const project = "https://proyek.supabase.co";
    expect(supabaseProjectUrl(`postgresql://postgres.proyek:sandi@${HOST}:5432/postgres`)).toBe(project);
    expect(supabaseProjectUrl("postgresql://postgres:sandi@db.proyek.supabase.co:5432/postgres")).toBe(project);
    expect(supabaseProjectUrl("postgresql://postgres.x:sandi@db.contoh.id:5432/postgres")).toBeNull();
    expect(supabaseProjectUrl("postgresql://a:b@db.proyek.supabase.co.contoh.id/uji")).toBeNull();
  });

  it("hanya database di komputer sendiri yang tanpa SSL", () => {
    expect(parseDatabaseUrl("postgres://a:b@localhost:5432/uji").ssl).toBe(false);
    expect(parseDatabaseUrl("postgres://a:b@[::1]:5432/uji").host).toBe("::1");
    expect(parseDatabaseUrl("postgres://a:b@db.contoh.id/uji").ssl).toEqual({ rejectUnauthorized: true });
    // Nama yang hanya mirip tidak memakai sertifikat Supabase.
    expect(parseDatabaseUrl("postgres://a:b@supabase.com.contoh.id/uji").ssl).toEqual({
      rejectUnauthorized: true,
    });
  });
});

describe("akun terbatas", () => {
  const url = (port: number, password = "sandi") =>
    `postgresql://postgres.proyek:${password}@${HOST}:${port}/postgres`;

  it("masuk ke proyek yang sama dengan sandinya sendiri", () => {
    const connection = accountConnection(url(6543), "web_reader");
    expect(connection.user).toBe("web_reader.proyek");
    expect(connection.password).toBe(accountPassword("sandi", "web_reader"));
    expect(connection).toMatchObject({ host: HOST, port: 6543, database: "postgres" });
    expect(accountConnection("postgres://a:b@localhost/uji", "web_writer").user).toBe("web_writer");
  });

  it("alamat mana pun dari tombol Connect boleh ditempel; situs selalu memakai mode transaksi", () => {
    expect(accountConnection(url(5432), "web_reader").port).toBe(6543);
    // Di luar pooler Supabase, port-nya dipakai apa adanya.
    expect(accountConnection("postgres://a:b@db.contoh.id:5433/uji", "web_reader").port).toBe(5433);
  });

  it("sandi tiap akun berbeda, tetap, dan ikut berubah bersama sandi pemilik", () => {
    const reader = accountPassword("sandi", "web_reader");
    expect(accountPassword("sandi", "web_reader")).toBe(reader);
    expect(accountPassword("sandi", "web_writer")).not.toBe(reader);
    expect(accountPassword("sandi2", "web_reader")).not.toBe(reader);
    expect(reader).toMatch(/^[\w-]{43}$/);
  });

  it("garamnya acak, supaya sandi pemilik tidak bisa ditebak dari jawaban server", () => {
    const saltOf = (verifier: string) => /:(.+?)\$/.exec(verifier)![1];
    const [first, second] = [accountVerifier("sandi", "web_reader"), accountVerifier("sandi", "web_reader")];
    expect(saltOf(first)).not.toBe(saltOf(second));
    for (const verifier of [first, second]) {
      expect(isAccountVerifier(verifier, "sandi", "web_reader")).toBe(true);
      expect(isAccountVerifier(verifier, "sandi2", "web_reader")).toBe(false);
      expect(isAccountVerifier(verifier, "sandi", "web_writer")).toBe(false);
    }
    expect(isAccountVerifier("bukan-verifier", "sandi", "web_reader")).toBe(false);
  });

  it("bentuk sandinya cocok dengan percakapan contoh di RFC 7677", () => {
    const nonce = "rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0";
    const salt = "W22ZaJ0SNY7soEsUEjb6gQ==";
    const conversation = `n=user,r=rOprNGfwEbeRWgbNEkqO,r=${nonce},s=${salt},i=4096,c=biws,r=${nonce}`;

    const verifier = scramVerifier("pencil", Buffer.from(salt, "base64"));
    const [, storedKey, serverKey] = /^SCRAM-SHA-256\$4096:W22ZaJ0SNY7soEsUEjb6gQ==\$(.+):(.+)$/
      .exec(verifier)!
      .map((part) => Buffer.from(part, "base64"));

    const sign = (key: Buffer) => createHmac("sha256", key).update(conversation).digest();
    expect(sign(serverKey).toString("base64")).toBe("6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=");
    const proof = Buffer.from("dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=", "base64");
    const signature = sign(storedKey);
    const clientKey = proof.map((byte, index) => byte ^ signature[index]);
    expect(createHash("sha256").update(clientKey).digest()).toEqual(storedKey);
  });
});

describe("sertifikat akar Supabase", () => {
  const certificate = new X509Certificate(SUPABASE_ROOT_CA);

  it("adalah sertifikat resmi yang dibagikan di dasbor", () => {
    expect(certificate.subject).toContain("CN=Supabase Root 2021 CA");
    expect(certificate.fingerprint256).toBe(
      "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA",
    );
  });

  it("masih berlaku lebih dari setahun", () => {
    const remaining = Date.parse(certificate.validTo) - Date.now();
    expect(
      remaining,
      "Sertifikat Supabase hampir habis. Unduh yang baru dari Database Settings, SSL Configuration.",
    ).toBeGreaterThan(365 * 86_400_000);
  });
});
