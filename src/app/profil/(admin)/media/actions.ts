"use server";

import { type ActionResult, finishAction } from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import { approvePin, rejectPin, removePin } from "@/lib/media/pins";
import { revalidateMediaPages } from "@/lib/media/revalidate";
import { attempt } from "@/lib/store/job";
import { setPinHighlight } from "@/lib/store/pins";

export async function approveMedia(id: string): Promise<ActionResult> {
  const admin = await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  return finishAction(await approvePin(id, admin.id), () => revalidateMediaPages(id));
}

export async function rejectMedia(id: string): Promise<ActionResult> {
  const admin = await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  return finishAction(await rejectPin(id, admin.id), () => revalidateMediaPages(id));
}

export async function togglePinMedia(id: string, pinned: boolean): Promise<ActionResult> {
  await requireFeature("media");
  if (!isValidId(id) || typeof pinned !== "boolean") return INVALID_INPUT;
  const saved = await attempt("media:highlight", "Gagal mengubah sorotan media.", () =>
    setPinHighlight(id, pinned),
  );
  return finishAction(saved, () => revalidateMediaPages(id));
}

export async function deleteMedia(id: string): Promise<ActionResult> {
  await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  return finishAction(await removePin(id), () => revalidateMediaPages(id));
}

/** Blokir IP pengunggah + tolak media terkait. */
export async function banMediaIp(id: string): Promise<ActionResult> {
  const admin = await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  const rejected = await rejectPin(id, admin.id, { blockUploader: true });
  return finishAction(rejected, () => revalidateMediaPages(id));
}
