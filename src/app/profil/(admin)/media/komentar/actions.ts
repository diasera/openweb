"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, finishAction } from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import { MEDIA_ADMIN_SECTIONS } from "@/lib/constants";
import * as comments from "@/lib/store/comments";
import { attempt } from "@/lib/store/job";

function revalidateComments(mediaIds: readonly string[]) {
  revalidatePath(MEDIA_ADMIN_SECTIONS.komentar.href);
  for (const id of new Set(mediaIds)) revalidatePath(`/pin/${id}`);
}

export async function deleteComment(id: string): Promise<ActionResult> {
  await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("comments:delete", "Gagal menghapus komentar.", () =>
    comments.deleteComment(id),
  );
  return finishAction(deleted, (mediaId) => revalidateComments([mediaId]));
}

/** Blokir IP penulis + hapus semua komentar dari IP tersebut (pola moderasi pesan). */
export async function banCommentIp(id: string): Promise<ActionResult> {
  const admin = await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  const banned = await attempt("comments:ban", "Gagal memblokir IP penulis.", () =>
    comments.banCommentAuthor(id, admin.id),
  );
  return finishAction(banned, revalidateComments);
}
