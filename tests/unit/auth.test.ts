import { scrypt } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  signDeviceToken,
  signSession,
  signVisitorToken,
  verifyDeviceToken,
  verifySession,
  verifyVisitorToken,
} from "@/lib/auth/session";

const TEST_SECRET = "unit-test-auth-secret-minimal-32-chars-0123456789";
const ORIGINAL_AUTH_SECRET = process.env.AUTH_SECRET;

beforeEach(() => {
  process.env.AUTH_SECRET = TEST_SECRET;
});

afterEach(() => {
  if (ORIGINAL_AUTH_SECRET === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = ORIGINAL_AUTH_SECRET;
});

function createLegacyScryptHash(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (err, derived) => {
      if (err) reject(err);
      else resolve(`scrypt$${salt}$${derived.toString("hex")}`);
    });
  });
}

describe("password hashing (scrypt OWASP + legacy compatibility)", () => {
  it("menghasilkan format scrypt$N=32768$r=8$p=1 dan memverifikasi dengan benar", async () => {
    const hashed = await hashPassword("rahasia-kuat-2026!");
    expect(hashed).toMatch(/^scrypt\$N=32768\$r=8\$p=1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(await verifyPassword("rahasia-kuat-2026!", hashed)).toBe(true);
    expect(await verifyPassword("salah", hashed)).toBe(false);
  });

  it("tetap memverifikasi hash format lama 3 bagian tanpa memaksa reset password", async () => {
    const legacy = await createLegacyScryptHash("sandi-lama-123", "0123456789abcdef");
    expect(await verifyPassword("sandi-lama-123", legacy)).toBe(true);
    expect(await verifyPassword("sandi-lain", legacy)).toBe(false);
  });

  it("menolak parameter scrypt tak valid atau melampaui batas aman", async () => {
    expect(await verifyPassword("abc", "scrypt$N=12345$r=8$p=1$aa$bb")).toBe(false);
    expect(await verifyPassword("abc", "scrypt$N=262144$r=8$p=1$aa$bb")).toBe(false);
    expect(await verifyPassword("abc", "bcrypt$aa$bb")).toBe(false);
  });
});

describe("JWT session, device cookie, & visitor token isolation", () => {
  it("menandatangani & memverifikasi sesi admin serta menolak token palsu", async () => {
    const payload = {
      sub: "11111111-1111-4111-8111-111111111111",
      role: "owner" as const,
      name: "Admin Utama",
      username: "owner",
      ver: 3,
    };
    const token = await signSession(payload);
    expect(await verifySession(token)).toEqual(payload);

    // Modifikasi payload JWT harus langsung ditolak
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}x.${parts[2]}`;
    expect(await verifySession(tampered)).toBeNull();
  });

  it("memisahkan audience sehingga device/visitor token tidak bisa dipakai sebagai sesi admin", async () => {
    const deviceToken = await signDeviceToken("OwnerSatu");
    expect(await verifyDeviceToken(deviceToken, "ownersatu")).toBeTruthy();
    expect(await verifyDeviceToken(deviceToken, "adminlain")).toBeNull();
    expect(await verifySession(deviceToken)).toBeNull();

    const visitorId = "22222222-2222-4222-8222-222222222222";
    const visitorToken = await signVisitorToken(visitorId);
    expect(visitorToken).toBeTruthy();
    expect(await verifyVisitorToken(visitorToken!)).toBe(visitorId);
    expect(await verifySession(visitorToken!)).toBeNull();
    expect(await signVisitorToken("not-a-uuid")).toBeNull();
  });
});
