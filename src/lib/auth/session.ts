import { SignJWT, jwtVerify } from "jose";
import { signingKey } from "@/lib/secrets";
import { isUuid } from "@/lib/utils/id";
import type { AdminRole } from "@/lib/db/rows";

/**
 * Tanda tangan & verifikasi token sesi (JWT HS256 via jose). Tidak menyentuh
 * cookie; itu tugas `src/lib/auth/index.ts`.
 */
export interface SessionPayload {
  sub: string; // id admin
  role: AdminRole;
  name: string;
  username: string;
  /** Harus sama dengan admins.session_version agar sesi diterima. */
  ver: number;
}

const MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 hari
export const SESSION_MAX_AGE = MAX_AGE_SECONDS;
const SESSION_ISSUER = "community-template";
const SESSION_AUDIENCE = "admin-session";
const DEVICE_AUDIENCE = "admin-device";
const VISITOR_AUDIENCE = "visitor-id";
export const DEVICE_MAX_AGE = 60 * 60 * 24 * 180; // 180 hari
export const VISITOR_MAX_AGE = 60 * 60 * 24 * 365; // 1 tahun

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(await signingKey());
}

export async function verifySession(
  token: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, await signingKey(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
    });
    if (
      typeof payload.sub === "string" &&
      (payload.role === "owner" || payload.role === "admin") &&
      typeof payload.name === "string" &&
      typeof payload.username === "string"
    ) {
      return {
        sub: payload.sub,
        role: payload.role as AdminRole,
        name: payload.name,
        username: payload.username,
        // Token sebelum versi sesi diperkenalkan setara dengan versi awal 1.
        ver: Number.isInteger(payload.ver) ? (payload.ver as number) : 1,
      };
    }
    return null;
  } catch {
    return null; // token invalid / kadaluarsa / tanda tangan salah
  }
}

/**
 * Penanda perangkat yang pernah login sukses (pola "device cookie" OWASP).
 * Hanya dipakai untuk mengisolasi kuota login perangkat ini dari trafik luar,
 * sehingga penyerang tidak bisa mengunci owner dari perangkatnya sendiri.
 * Bukan bukti autentikasi.
 */
export async function signDeviceToken(username: string): Promise<string> {
  return new SignJWT({
    username: username.toLowerCase(),
    did: crypto.randomUUID(),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(DEVICE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${DEVICE_MAX_AGE}s`)
    .sign(await signingKey());
}

/** Verifikasi token perangkat & kembalikan kunci unik perangkat (atau null). */
export async function verifyDeviceToken(
  token: string | undefined,
  username: string,
): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await signingKey(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: DEVICE_AUDIENCE,
    });
    if (payload.username !== username.toLowerCase()) return null;
    return typeof payload.did === "string" && isUuid(payload.did)
      ? payload.did
      : `legacy:${payload.iat ?? 0}`;
  } catch {
    return null;
  }
}

/**
 * Token identitas pengunjung bertanda tangan HMAC dengan audience terpisah,
 * sehingga klien tidak bisa memalsukan `visitor_id` milik pengunjung lain
 * (IDOR unsubscribe push) atau memutar UUID acak untuk melewati dedup like.
 */
export async function signVisitorToken(visitorId: string): Promise<string | null> {
  if (!isUuid(visitorId)) return null;
  try {
    return await new SignJWT({ sub: visitorId })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(SESSION_ISSUER)
      .setAudience(VISITOR_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${VISITOR_MAX_AGE}s`)
      .sign(await signingKey());
  } catch {
    return null;
  }
}

export async function verifyVisitorToken(
  token: string | undefined,
): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await signingKey(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: VISITOR_AUDIENCE,
    });
    return typeof payload.sub === "string" && isUuid(payload.sub)
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}
