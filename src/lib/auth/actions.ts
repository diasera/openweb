"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type ActionResult, validationErrorMessage } from "@/lib/action-result";
import {
  endAdminSession,
  getOwnerSetupState,
  requireAdmin,
  startAdminSession,
  trustedDeviceKeyFor,
} from "@/lib/auth";
import {
  adminNameSchema,
  adminPasswordSchema,
  adminUsernameSchema,
  optionalAdminPasswordSchema,
} from "@/lib/auth/credentials";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "@/lib/auth/password";
import { ADMIN_FEATURES, isAdminAuthRoute, isAdminProfileRoute } from "@/lib/constants";
import { hasDatabase } from "@/lib/db";
import {
  consumeRateLimit,
  consumeRateLimits,
  RATE_LIMITS,
  rateLimitError,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";
import * as accounts from "@/lib/store/accounts";
import { attempt } from "@/lib/store/job";

type AuthEchoField = "name" | "username";

/** Bentuk state form auth (dipakai useActionState di form login/setup). */
export interface AuthState {
  error?: string;
  /**
   * Isian non-rahasia yang dikirim balik sebagai defaultValue: React 19
   * mengosongkan field tak terkendali setiap kali <form action> selesai,
   * termasuk saat login gagal. Password sengaja tidak pernah ikut.
   */
  values?: Partial<Record<AuthEchoField, string>>;
}

const NO_DB: AuthState = {
  error:
    "Database belum terhubung. Isi DATABASE_URL di .env, lalu nyalakan ulang situsnya.",
};

const ECHO_MAX_LENGTH = 120;

function echoFields(
  formData: FormData,
  fields: readonly AuthEchoField[],
): AuthState["values"] {
  return Object.fromEntries(
    fields.map((field) => {
      const value = formData.get(field);
      return [
        field,
        typeof value === "string" ? value.slice(0, ECHO_MAX_LENGTH) : "",
      ];
    }),
  );
}

const setupSchema = z
  .object({
    name: adminNameSchema,
    username: adminUsernameSchema.toLowerCase(),
    password: adminPasswordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirm"],
  });

/** Setup owner pertama kali. Setelah sukses, menu admin muncul di profil. */
export async function setupOwnerAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const state = await setupOwner(formData);
  return { ...state, values: echoFields(formData, ["name", "username"]) };
}

async function setupOwner(formData: FormData): Promise<AuthState> {
  if (!hasDatabase()) return NO_DB;
  const parsed = setupSchema.safeParse({
    name: formData.get("name"),
    username: formData.get("username"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    return { error: validationErrorMessage(parsed) };
  }

  const limited = rateLimitError(
    await consumeRateLimit(RATE_LIMITS.ownerSetup, requestRateLimitIdentity(await headers())),
    "Terlalu banyak percobaan setup.",
  );
  if (limited) return { error: limited };

  // Cegah pembuatan owner kedua (idempoten & aman).
  const ownerState = await getOwnerSetupState();
  if (ownerState === "exists") {
    return { error: "Owner sudah ada. Silakan login." };
  }
  if (ownerState === "unavailable") {
    return { error: "Database belum dapat dihubungi. Periksa konfigurasi server." };
  }

  const { name, username, password } = parsed.data;
  const passwordHash = await hashPassword(password);
  const permissions = Object.fromEntries(ADMIN_FEATURES.map((feature) => [feature, true]));
  const owner = await attempt(
    "auth:setup-owner",
    "Gagal membuat owner. Periksa log server dan konfigurasi database.",
    () => accounts.createOwner({ name, username, passwordHash, permissions }),
  );
  if (!owner.ok) return { error: owner.error };

  await startAdminSession(owner.data);
  redirect("/profil");
}

const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username wajib diisi")
    .max(30, "Username tidak valid")
    .toLowerCase(),
  password: z
    .string()
    .min(1, "Password wajib diisi")
    .max(200, "Password tidak valid"),
});

/** Login owner/admin. Pesan error disamakan untuk cegah user enumeration. */
export async function loginAction(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const state = await login(formData);
  return { ...state, values: echoFields(formData, ["username"]) };
}

async function login(formData: FormData): Promise<AuthState> {
  if (!hasDatabase()) return NO_DB;
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: validationErrorMessage(parsed) };
  }

  const { username, password } = parsed.data;
  const identity = requestRateLimitIdentity(await headers());
  // Perangkat yang pernah login sukses memakai kuota terisolasi per-perangkat,
  // sehingga serangan dari luar pada IP/NAT bersama tidak bisa mengunci pemilik akun.
  const trustedDeviceKey = await trustedDeviceKeyFor(username);
  const limited = rateLimitError(
    await consumeRateLimits(
      trustedDeviceKey
        ? [[RATE_LIMITS.loginTrustedDevice, [trustedDeviceKey, username]]]
        : [
            [RATE_LIMITS.loginPair, [...identity, username]],
            [RATE_LIMITS.loginAccount, [username]],
            [RATE_LIMITS.loginIp, identity],
          ],
    ),
    "Terlalu banyak percobaan login.",
  );
  if (limited) return { error: limited };

  const found = await attempt(
    "auth:login",
    "Layanan login sedang bermasalah. Coba lagi sebentar.",
    () => accounts.findSignInAccount(username),
  );
  if (!found.ok) return { error: found.error };

  const { account: admin = null, passwordHash = DUMMY_PASSWORD_HASH } = found.data ?? {};
  const passwordOk = await verifyPassword(password, passwordHash);
  if (!admin?.is_active || !passwordOk) return { error: "Username atau password salah" };

  await attempt("auth:last-login", "", () => accounts.recordSignIn(admin.id));
  await startAdminSession(admin);

  // Cegah open redirect & loop ke halaman auth: hanya izinkan route kelola profil kanonis.
  const next = String(formData.get("next") ?? "").trim();
  const safeNext =
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.includes("..") &&
    !next.includes("\\") &&
    isAdminProfileRoute(next) &&
    !isAdminAuthRoute(next)
      ? next
      : "/profil";
  redirect(safeNext as Route);
}

export async function logoutAction(): Promise<void> {
  await endAdminSession();
  redirect("/profil");
}

const accountSchema = z
  .object({
    name: adminNameSchema,
    currentPassword: z
      .string()
      .min(1, "Password saat ini wajib diisi")
      .max(200, "Password tidak valid"),
    newPassword: optionalAdminPasswordSchema,
    confirm: z.string(),
  })
  .refine((d) => d.newPassword === d.confirm, {
    message: "Konfirmasi password baru tidak cocok",
    path: ["confirm"],
  });

/**
 * Ubah nama/password akun sendiri (termasuk owner). Password baru mencabut
 * seluruh sesi lama lewat trigger versi sesi; sesi perangkat ini diterbitkan ulang.
 */
export async function updateOwnAccountAction(
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = accountSchema.safeParse({
    name: formData.get("name") ?? "",
    currentPassword: formData.get("currentPassword") ?? "",
    newPassword: formData.get("newPassword") ?? "",
    confirm: formData.get("confirm") ?? "",
  });
  if (!parsed.success) {
    return { error: validationErrorMessage(parsed) };
  }

  const limited = rateLimitError(
    await consumeRateLimit(RATE_LIMITS.accountUpdate, [admin.id]),
    "Terlalu banyak percobaan.",
  );
  if (limited) return { error: limited };

  const { name, currentPassword, newPassword } = parsed.data;
  const current = await attempt("auth:own-password", "Gagal memverifikasi akun.", () =>
    accounts.getPasswordHash(admin.id),
  );
  if (!current.ok) return { error: current.error };
  if (!(await verifyPassword(currentPassword, current.data))) {
    return { error: "Password saat ini salah." };
  }

  const passwordHash = newPassword ? await hashPassword(newPassword) : undefined;
  const updated = await attempt("auth:own-account", "Gagal menyimpan akun.", () =>
    accounts.updateOwnAccount(admin.id, { name, passwordHash }),
  );
  if (!updated.ok) return { error: updated.error };

  await startAdminSession(updated.data);
  revalidatePath("/profil");
  revalidatePath("/profil/admin");
  return {};
}
