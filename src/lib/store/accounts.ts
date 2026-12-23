import { sql } from "kysely";
import { ADMIN_ACCOUNT_COLUMNS } from "@/lib/admin/shapes";
import { writeDb } from "@/lib/db";
import type { AdminAccount, FeaturePermissions } from "@/lib/db/rows";
import { orGone, rejecting } from "./job";

/** `passwordHash` hanya untuk pemeriksaan sandi; jangan pernah diteruskan ke halaman. */
export interface SignInAccount {
  account: AdminAccount;
  passwordHash: string;
}

export async function findSignInAccount(username: string): Promise<SignInAccount | null> {
  const row = await writeDb()
    .selectFrom("admins")
    .select([...ADMIN_ACCOUNT_COLUMNS, "password_hash"])
    .where("username", "=", username)
    .executeTakeFirst();
  if (!row) return null;
  const { password_hash: passwordHash, ...account } = row;
  return { account, passwordHash };
}

export async function getPasswordHash(id: string): Promise<string> {
  const { password_hash: passwordHash } = await writeDb()
    .selectFrom("admins")
    .select("password_hash")
    .where("id", "=", id)
    .executeTakeFirstOrThrow(orGone());
  return passwordHash;
}

export async function recordSignIn(id: string): Promise<void> {
  await writeDb()
    .updateTable("admins")
    .set({ last_login_at: sql<string>`now()` })
    .where("id", "=", id)
    .execute();
}

/** Naikkan versi sesi, jadi salinan cookie lama langsung ditolak. */
export async function revokeSessions(id: string, version: number): Promise<void> {
  await writeDb()
    .updateTable("admins")
    .set({ session_version: version + 1 })
    .where("id", "=", id)
    .where("session_version", "=", version)
    .execute();
}

export interface NewAccount {
  name: string;
  username: string;
  passwordHash: string;
  permissions: FeaturePermissions;
}

const accountRow = ({ passwordHash, permissions, ...account }: NewAccount) => ({
  ...account,
  password_hash: passwordHash,
  permissions: JSON.stringify(permissions),
});

/** Pemilik situs hanya satu, walau dua pendaftaran datang bersamaan. */
export function createOwner(owner: NewAccount): Promise<AdminAccount> {
  const duplicate = "Owner sudah dibuat oleh permintaan lain. Silakan login.";
  return rejecting({ duplicate }, () =>
    writeDb()
      .insertInto("admins")
      .values({ ...accountRow(owner), role: "owner" })
      .returning(ADMIN_ACCOUNT_COLUMNS)
      .executeTakeFirstOrThrow(),
  );
}

export async function createAdmin(admin: NewAccount): Promise<void> {
  await rejecting({ duplicate: "Username sudah dipakai." }, () =>
    writeDb()
      .insertInto("admins")
      .values({ ...accountRow(admin), role: "admin" })
      .execute(),
  );
}

const NOT_AN_ADMIN = "Admin tidak ditemukan atau akun owner dipilih.";

/** Akun pemilik tidak pernah bisa diubah lewat jalur ini. */
export async function updateAdmin(
  id: string,
  admin: Pick<AdminAccount, "is_active" | "name" | "permissions"> & { passwordHash?: string },
): Promise<void> {
  const { passwordHash, permissions, ...account } = admin;
  await writeDb()
    .updateTable("admins")
    .set({
      ...account,
      permissions: JSON.stringify(permissions),
      ...(passwordHash && { password_hash: passwordHash }),
    })
    .where("id", "=", id)
    .where("role", "=", "admin")
    .returning("id")
    .executeTakeFirstOrThrow(orGone(NOT_AN_ADMIN));
}

export async function deleteAdmin(id: string): Promise<void> {
  await writeDb()
    .deleteFrom("admins")
    .where("id", "=", id)
    .where("role", "=", "admin")
    .returning("id")
    .executeTakeFirstOrThrow(orGone(NOT_AN_ADMIN));
}

/** Ubah akun sendiri. Sandi baru mencabut semua sesi, termasuk yang sedang dipakai. */
export function updateOwnAccount(
  id: string,
  { name, passwordHash }: { name: string; passwordHash?: string },
): Promise<AdminAccount> {
  return writeDb()
    .updateTable("admins")
    .set({ name, ...(passwordHash && { password_hash: passwordHash }) })
    .where("id", "=", id)
    .returning(ADMIN_ACCOUNT_COLUMNS)
    .executeTakeFirstOrThrow(orGone());
}
