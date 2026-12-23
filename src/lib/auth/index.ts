import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ADMIN_AUTH_PATHS,
  DEVICE_COOKIE,
  SESSION_COOKIE,
  type AdminFeature,
} from "@/lib/constants";
import { getAdminAccount, hasOwner } from "@/lib/admin";
import { hasDatabase } from "@/lib/db";
import type { AdminAccount } from "@/lib/db/rows";
import { revokeSessions } from "@/lib/store/accounts";
import { attempt } from "@/lib/store/job";
import { canAccess } from "./permissions";
import {
  DEVICE_MAX_AGE,
  signDeviceToken,
  signSession,
  verifyDeviceToken,
  verifySession,
  SESSION_MAX_AGE,
  type SessionPayload,
} from "./session";

export * from "./permissions";

const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
} as const;

/**
 * Mulai sesi admin: cookie sesi (HttpOnly + Secure + SameSite=Lax) dan penanda
 * perangkat tepercaya untuk kuota login per-akun.
 */
export async function startAdminSession(
  admin: Pick<AdminAccount, "id" | "role" | "name" | "username" | "session_version">,
): Promise<void> {
  const payload: SessionPayload = {
    sub: admin.id,
    role: admin.role,
    name: admin.name,
    username: admin.username,
    ver: admin.session_version,
  };
  const [token, deviceToken] = await Promise.all([
    signSession(payload),
    signDeviceToken(admin.username),
  ]);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    ...AUTH_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE,
  });
  cookieStore.set(DEVICE_COOKIE, deviceToken, {
    ...AUTH_COOKIE_OPTIONS,
    maxAge: DEVICE_MAX_AGE,
  });
}

/**
 * Akhiri sesi admin secara tuntas: naikkan `session_version` di server agar
 * salinan JWT lama langsung tidak berlaku, lalu bersihkan cookie sesi.
 * Cookie perangkat tepercaya (`DEVICE_COOKIE`) sengaja dipertahankan sesuai
 * pola OWASP agar serangan brute-force eksternal tidak mengunci pemilik akun.
 */
export async function endAdminSession(): Promise<void> {
  const session = await getSession();
  if (session) await attempt("auth:logout", "", () => revokeSessions(session.sub, session.ver));
  (await cookies()).delete(SESSION_COOKIE);
}

/** Kunci kuota terisolasi bagi perangkat tepercaya yang valid untuk username ini. */
export async function trustedDeviceKeyFor(
  username: string,
): Promise<string | null> {
  const cookieStore = await cookies();
  return verifyDeviceToken(cookieStore.get(DEVICE_COOKIE)?.value, username);
}

async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token);
}

/**
 * Ambil akun admin dari DB sesuai sesi (deduplikasi per-request via React.cache).
 * null bila belum login, nonaktif, atau sesinya sudah dicabut (versi sesi tertinggal).
 * Database yang tidak bisa dihubungi melempar galat, bukan dianggap belum login.
 */
export const getCurrentAdmin = cache(async (): Promise<AdminAccount | null> => {
  if (!hasDatabase()) return null;
  const session = await getSession();
  if (!session) return null;
  const account = await getAdminAccount(session.sub);
  return account?.is_active && account.session_version === session.ver ? account : null;
});

export type OwnerSetupState = "exists" | "missing" | "unavailable";

/** Periksa status keberadaan owner secara eksplisit agar error DB tidak dianggap instalasi kosong. */
export async function getOwnerSetupState(): Promise<OwnerSetupState> {
  if (!hasDatabase()) return "missing";
  try {
    return (await hasOwner()) ? "exists" : "missing";
  } catch (error) {
    console.error("[auth:owner-check] gagal memeriksa status owner", {
      message: error instanceof Error ? error.message : String(error),
    });
    return "unavailable";
  }
}

/** Apakah owner sudah pernah dibuat? Menentukan alur setup vs login. */
export async function ownerExists(): Promise<boolean> {
  const state = await getOwnerSetupState();
  // Saat DB sementara bermasalah, fail-safe ke halaman login (bukan form setup owner).
  return state !== "missing";
}

/** Wajib login. Dipakai semua halaman dan action profil admin (guard terpusat). */
export async function requireAdmin(): Promise<AdminAccount> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect(ADMIN_AUTH_PATHS.login);
  return admin;
}

/** Wajib login + punya izin fitur tertentu. Kalau tidak, balik ke profil. */
export async function requireFeature(
  feature: AdminFeature,
): Promise<AdminAccount> {
  const admin = await requireAdmin();
  if (!canAccess(admin, feature)) redirect("/profil");
  return admin;
}
