import { writeDb } from "@/lib/db";
import type { AdminAccount } from "@/lib/db/rows";
import { ADMIN_ACCOUNT_COLUMNS } from "../shapes";

/** Akun pengelola, pemilik lebih dulu. */
export function getAdmins(): Promise<AdminAccount[]> {
  return writeDb()
    .selectFrom("admins")
    .select(ADMIN_ACCOUNT_COLUMNS)
    .orderBy("role")
    .orderBy("created_at")
    .execute();
}

export async function getAdminAccount(id: string): Promise<AdminAccount | null> {
  const account = await writeDb()
    .selectFrom("admins")
    .select(ADMIN_ACCOUNT_COLUMNS)
    .where("id", "=", id)
    .executeTakeFirst();
  return account ?? null;
}

export async function hasOwner(): Promise<boolean> {
  const owner = await writeDb()
    .selectFrom("admins")
    .select("id")
    .where("role", "=", "owner")
    .executeTakeFirst();
  return owner !== undefined;
}
