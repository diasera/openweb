"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import {
  adminNameSchema,
  adminPasswordSchema,
  adminUsernameSchema,
  optionalAdminPasswordSchema,
} from "@/lib/auth/credentials";
import { hashPassword } from "@/lib/auth/password";
import { adminFeatureHref, ASSIGNABLE_FEATURES } from "@/lib/constants";
import type { FeaturePermissions } from "@/lib/db/rows";
import * as accounts from "@/lib/store/accounts";
import { attempt } from "@/lib/store/job";

/** Centang izin dari form -> peta { fitur: boolean } (hanya fitur yang boleh diberikan). */
function permissionsFromForm(formData: FormData): FeaturePermissions {
  return Object.fromEntries(
    ASSIGNABLE_FEATURES.map((feature) => [feature, formData.get(`perm_${feature}`) === "on"]),
  );
}

const createSchema = z.object({
  name: adminNameSchema,
  username: adminUsernameSchema.toLowerCase(),
  password: adminPasswordSchema,
});

const updateSchema = z.object({
  id: z.uuid("ID admin tidak valid"),
  name: adminNameSchema,
  password: optionalAdminPasswordSchema,
});

function revalidateAdmins() {
  revalidatePath(adminFeatureHref("admin"));
}

/** Owner menambah admin baru (fitur ownerOnly: requireFeature menolak admin biasa). */
export async function createAdmin(formData: FormData): Promise<ActionResult> {
  await requireFeature("admin");
  const parsed = createSchema.safeParse({
    name: formData.get("name") ?? "",
    username: formData.get("username") ?? "",
    password: formData.get("password") ?? "",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };

  const { password, ...account } = parsed.data;
  const passwordHash = await hashPassword(password);
  const permissions = permissionsFromForm(formData);
  const created = await attempt("admins:create", "Gagal membuat admin.", () =>
    accounts.createAdmin({ ...account, passwordHash, permissions }),
  );
  return finishAction(created, revalidateAdmins);
}

export async function updateAdmin(formData: FormData): Promise<ActionResult> {
  await requireFeature("admin");
  const parsed = updateSchema.safeParse({
    id: formData.get("id") ?? "",
    name: formData.get("name") ?? "",
    password: formData.get("password") ?? "",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };

  const { id, name, password } = parsed.data;
  const passwordHash = password ? await hashPassword(password) : undefined;
  const updated = await attempt("admins:update", "Gagal memperbarui admin.", () =>
    accounts.updateAdmin(id, {
      name,
      passwordHash,
      permissions: permissionsFromForm(formData),
      is_active: formData.get("is_active") === "on",
    }),
  );
  return finishAction(updated, revalidateAdmins);
}

export async function deleteAdmin(id: string): Promise<ActionResult> {
  await requireFeature("admin");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("admins:delete", "Gagal menghapus admin.", () =>
    accounts.deleteAdmin(id),
  );
  return finishAction(deleted, revalidateAdmins);
}
