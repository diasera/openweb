"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { canAccess, requireFeature } from "@/lib/auth";
import { adminFeatureHref, MEDIA_ADMIN_SECTIONS } from "@/lib/constants";
import { revalidatePinPages } from "@/lib/media/revalidate";
import { revalidateSeoIndexes } from "@/lib/seo/revalidate";
import * as content from "@/lib/store/content";
import { attempt } from "@/lib/store/job";
import { setPinAlbum } from "@/lib/store/pins";

const optionalUuid = z.union([z.literal(""), z.uuid("Acara tidak valid")]);

const schema = z.object({
  id: optionalUuid,
  title: z.string().trim().min(1, "Judul album wajib diisi").max(120),
  description: z.string().trim().max(300),
  event_id: optionalUuid,
});

function revalidateAlbums(slugs: readonly string[]) {
  revalidatePath(MEDIA_ADMIN_SECTIONS.album.href);
  revalidatePath(adminFeatureHref("media"));
  revalidatePath("/album");
  revalidatePath("/agenda");
  for (const slug of new Set(slugs)) revalidatePath(`/album/${slug}`);
  // Nama album dan urutan isinya tampil di halaman pin.
  revalidatePinPages();
  revalidateSeoIndexes();
}

export async function saveAlbum(formData: FormData): Promise<ActionResult> {
  const admin = await requireFeature("media");
  const parsed = schema.safeParse({
    id: formData.get("id") ?? "",
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    event_id: formData.get("event_id") ?? "",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };
  const { id, title, description, event_id: eventId } = parsed.data;

  const fallback = id ? "Gagal memperbarui album." : "Gagal membuat album.";
  const saved = await attempt("albums:save", fallback, () =>
    content.saveAlbum(
      id || null,
      { title, description: description || null, eventId: eventId || null },
      // Admin khusus media tidak boleh mengintip/menautkan acara draf baru tanpa izin agenda.
      { adminId: admin.id, seesDrafts: canAccess(admin, "agenda") },
    ),
  );
  return finishAction(saved, revalidateAlbums);
}

export async function deleteAlbum(id: string): Promise<ActionResult> {
  await requireFeature("media");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("albums:delete", "Gagal menghapus album.", () =>
    content.deleteAlbum(id),
  );
  return finishAction(deleted, (slug) => revalidateAlbums([slug]));
}

/** Masukkan/keluarkan satu media dari album (dipakai kartu moderasi). */
export async function setMediaAlbum(
  mediaId: string,
  albumId: string | null,
): Promise<ActionResult> {
  await requireFeature("media");
  if (!isValidId(mediaId) || (albumId !== null && !isValidId(albumId))) {
    return INVALID_INPUT;
  }
  const moved = await attempt("media:album", "Gagal mengubah album media.", () =>
    setPinAlbum(mediaId, albumId),
  );
  return finishAction(moved, revalidateAlbums);
}
