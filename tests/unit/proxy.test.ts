import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIE } from "@/lib/constants";
import { proxy } from "@/proxy";

const visit = (path: string, session?: string) =>
  proxy(
    new NextRequest(`https://situs.id${path}`, {
      headers: session ? { cookie: `${SESSION_COOKIE}=${session}` } : {},
    }),
  ).headers.get("location");
const token = (lifetime: string) =>
  new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(lifetime)
    .sign(new TextEncoder().encode("kunci-apa-pun"));

describe("penjaga rute panel", () => {
  const login = "https://situs.id/profil/login?next=%2Fprofil%2Fmedia";

  it("yang belum masuk diantar ke login, lengkap dengan tujuannya", async () => {
    expect(visit("/profil/media")).toBe(login);
    expect(visit("/profil/media", "bukan-token")).toBe(login);
    expect(visit("/profil/media", await token("-1 minute"))).toBe(login);
  });

  it("sesi yang masih berlaku diteruskan; keasliannya diperiksa halamannya", async () => {
    expect(visit("/profil/media", await token("1 hour"))).toBeNull();
  });

  it("halaman publik dan halaman login sendiri tidak dihalangi", () => {
    for (const path of ["/profil", "/profil/nadia-putri", "/profil/login", "/profil/setup"]) {
      expect([path, visit(path)]).toEqual([path, null]);
    }
  });
});
