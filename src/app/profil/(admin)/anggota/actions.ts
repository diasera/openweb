"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import {
  removeManagedImageIfUnused,
  resolveManagedImageFromForm,
} from "@/lib/assets/managed-images";
import { requireFeature } from "@/lib/auth";
import { adminFeatureHref } from "@/lib/constants";
import { revalidatePinPages } from "@/lib/media/revalidate";
import { memberProfilePath } from "@/lib/members/slug";
import { revalidateSeoIndexes } from "@/lib/seo/revalidate";
import { attempt } from "@/lib/store/job";
import { relinkMember } from "@/lib/store/mentions";
import * as site from "@/lib/store/site";

const schema = z.object({
  id: z.union([z.literal(""), z.uuid("ID anggota tidak valid")]),
  name: z.string().trim().min(1, "Nama wajib diisi").max(80),
  nim: z.string().trim().max(30),
  position: z.string().trim().max(40),
  bio: z.string().trim().max(400),
  sort_order: z.coerce.number().int().min(0).max(100000).catch(0),
});

const removePhotoIfUnused = (url: string) =>
  removeManagedImageIfUnused({ kind: "member-photo", url }, site.memberPhotoInUse);

/** Anggota tampil di admin, dasbor, beranda (rail), direktori, dan Tentang. */
function revalidateMembers(slugs: readonly string[]) {
  revalidatePath(adminFeatureHref("anggota"));
  revalidatePath("/profil");
  revalidatePath("/");
  revalidatePath("/anggota");
  revalidatePath("/tentang");
  revalidatePath("/kilas-balik");
  updateTag("wrapped");
  for (const slug of new Set(slugs)) revalidatePath(memberProfilePath({ slug }));
  // Nama dan foto anggota yang ditandai tampil di halaman pin.
  revalidatePinPages();
  revalidateSeoIndexes();
}

export async function saveMember(formData: FormData): Promise<ActionResult> {
  const admin = await requireFeature("anggota");
  const parsed = schema.safeParse({
    id: formData.get("id") ?? "",
    name: formData.get("name") ?? "",
    nim: formData.get("nim") ?? "",
    position: formData.get("position") ?? "",
    bio: formData.get("bio") ?? "",
    sort_order: formData.get("sort_order") ?? 0,
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };
  const { id, name, nim, position, bio, sort_order } = parsed.data;

  // Foto opsional — diperiksa terakhir, setelah semua isian lolos.
  const photo = await resolveManagedImageFromForm("member-photo", formData, "photo", admin.id);
  if (!photo.ok) return { error: photo.error };
  const newPhoto = photo.asset?.url;
  const removesPhoto = formData.get("photo_remove") === "1";

  const fallback = id ? "Gagal memperbarui anggota." : "Gagal menambahkan anggota.";
  const saved = await attempt("members:save", fallback, () =>
    site.saveMember(id || null, {
      name,
      nim: nim || null,
      position: position || null,
      is_pengurus: formData.get("is_pengurus") === "on",
      bio: bio || null,
      sort_order,
      photo_url: newPhoto ?? (removesPhoto ? null : undefined),
    }),
  );
  if (!saved.ok) {
    if (newPhoto) await removePhotoIfUnused(newPhoto);
    return { error: saved.error };
  }

  const { id: memberId, slug, previous } = saved.data;
  if (previous?.photo_url && (newPhoto || removesPhoto)) {
    await removePhotoIfUnused(previous.photo_url);
  }
  if (previous?.name !== name) {
    after(() => attempt("members:relink", "", () => relinkMember(memberId)));
  }
  revalidateMembers(previous ? [previous.slug, slug] : [slug]);
  return {};
}

export async function deleteMember(id: string): Promise<ActionResult> {
  await requireFeature("anggota");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("members:delete", "Gagal menghapus anggota.", () =>
    site.deleteMember(id),
  );
  if (deleted.ok && deleted.data.photo_url) await removePhotoIfUnused(deleted.data.photo_url);
  return finishAction(deleted, ({ slug }) => revalidateMembers([slug]));
}
