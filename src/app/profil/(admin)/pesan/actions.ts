"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, finishAction } from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import { adminFeatureHref } from "@/lib/constants";
import { attempt } from "@/lib/store/job";
import * as messages from "@/lib/store/messages";

/** Pesan tampil di kotak admin, dasbor, beranda (yang dipin), dan /pesan. */
function revalidateMessages() {
  revalidatePath(adminFeatureHref("pesan"));
  revalidatePath("/profil");
  revalidatePath("/");
  revalidatePath("/pesan");
}

export async function togglePinMessage(id: string, pinned: boolean): Promise<ActionResult> {
  await requireFeature("pesan");
  if (!isValidId(id) || typeof pinned !== "boolean") return INVALID_INPUT;
  const saved = await attempt("messages:pin", "Gagal mengubah sematan pesan.", () =>
    messages.setMessagePinned(id, pinned),
  );
  return finishAction(saved, revalidateMessages);
}

export async function setMessageRead(id: string, read: boolean): Promise<ActionResult> {
  await requireFeature("pesan");
  if (!isValidId(id) || typeof read !== "boolean") return INVALID_INPUT;
  const saved = await attempt("messages:read", "Gagal mengubah status baca pesan.", () =>
    messages.setMessageRead(id, read),
  );
  return finishAction(saved, revalidateMessages);
}

export async function deleteMessage(id: string): Promise<ActionResult> {
  await requireFeature("pesan");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("messages:delete", "Gagal menghapus pesan.", () =>
    messages.deleteMessage(id),
  );
  return finishAction(deleted, revalidateMessages);
}

/** Blokir IP pengirim + hapus semua pesan dari IP tersebut. */
export async function banMessageIp(id: string): Promise<ActionResult> {
  const admin = await requireFeature("pesan");
  if (!isValidId(id)) return INVALID_INPUT;
  const banned = await attempt("messages:ban", "Gagal memblokir IP pengirim.", () =>
    messages.banMessageSender(id, admin.id),
  );
  return finishAction(banned, revalidateMessages);
}

export async function markAllMessagesRead(): Promise<ActionResult> {
  await requireFeature("pesan");
  const fallback = "Gagal menandai pesan sebagai sudah dibaca.";
  const saved = await attempt("messages:read-all", fallback, messages.markAllMessagesRead);
  return finishAction(saved, revalidateMessages);
}
