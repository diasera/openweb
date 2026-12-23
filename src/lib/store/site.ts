import { writeDb } from "@/lib/db";
import type { MemberRow, SiteSettingsRow } from "@/lib/db/rows";
import { RESERVED_MEMBER_SLUGS, slugifyMemberName } from "@/lib/members/slug";
import { SITE_IMAGE_FIELDS } from "@/lib/site-config";
import { asJson, orGone, transaction } from "./job";
import { claimSlug, renamedFrom } from "./slugs";

// ---- Anggota ----------------------------------------------------------------------

export type MemberDraft = Pick<
  MemberRow,
  "bio" | "is_pengurus" | "name" | "nim" | "position" | "sort_order"
> & {
  /** Tidak diisi = fotonya tidak berubah. */
  photo_url?: string | null;
};

export interface SavedMember {
  id: string;
  slug: string;
  previous: Pick<MemberRow, "name" | "photo_url" | "slug"> | null;
}

/** `id: null` = anggota baru. Alamat profil lama tetap dialihkan setelah nama diganti. */
export function saveMember(id: string | null, member: MemberDraft): Promise<SavedMember> {
  return transaction(async (change) => {
    const current = id
      ? await change
          .selectFrom("members")
          .select(["id", "name", "slug", "previous_slugs", "photo_url"])
          .where("id", "=", id)
          .forUpdate()
          .executeTakeFirstOrThrow(orGone("Anggota tidak ditemukan."))
      : null;
    const slug = await claimSlug(
      change,
      "members",
      slugifyMemberName(member.name),
      current,
      RESERVED_MEMBER_SLUGS,
    );
    const saved = current
      ? await change
          .updateTable("members")
          .set({ ...member, slug, ...renamedFrom(current, slug) })
          .where("id", "=", current.id)
          .returning("id")
          .executeTakeFirstOrThrow()
      : await change
          .insertInto("members")
          .values({ ...member, slug })
          .returning("id")
          .executeTakeFirstOrThrow();
    return { id: saved.id, slug, previous: current };
  });
}

/** Tag dan sebutannya ikut terhapus. */
export function deleteMember(id: string): Promise<Pick<MemberRow, "photo_url" | "slug">> {
  return writeDb()
    .deleteFrom("members")
    .where("id", "=", id)
    .returning(["slug", "photo_url"])
    .executeTakeFirstOrThrow(orGone());
}

export async function memberPhotoInUse(url: string): Promise<boolean> {
  const member = await writeDb()
    .selectFrom("members")
    .select("id")
    .where("photo_url", "=", url)
    .limit(1)
    .executeTakeFirst();
  return member !== undefined;
}

// ---- Pengaturan situs ---------------------------------------------------------------

const IMAGE_COLUMNS = SITE_IMAGE_FIELDS.map((field) => field.column);

export type SettingsImages = Pick<
  SiteSettingsRow,
  (typeof IMAGE_COLUMNS)[number] | "hero_image_height" | "hero_image_width" | "updated_at"
>;

/** Gambar yang terpasang, dibaca langsung tanpa cache sebelum menyimpan. */
export function readSettingsImages(): Promise<SettingsImages> {
  return writeDb()
    .selectFrom("site_settings")
    .select([...IMAGE_COLUMNS, "hero_image_width", "hero_image_height", "updated_at"])
    .where("id", "=", 1)
    .executeTakeFirstOrThrow(orGone("Baris konfigurasi website belum tersedia."));
}

/** Simpan sebagian pengaturan, selama belum ada sesi lain yang mengubahnya sejak `updatedAt`. */
export async function saveSettings(
  { content_labels: labels, social, theme, ...settings }: Partial<Omit<SiteSettingsRow, "id">>,
  updatedAt: string,
): Promise<void> {
  await writeDb()
    .updateTable("site_settings")
    .set({
      ...settings,
      ...(labels && { content_labels: JSON.stringify(labels) }),
      ...(social !== undefined && { social: asJson(social) }),
      ...(theme !== undefined && { theme: asJson(theme) }),
    })
    .where("id", "=", 1)
    .where("updated_at", "=", updatedAt)
    .returning("id")
    .executeTakeFirstOrThrow(
      orGone("Pengaturan berubah di sesi lain. Muat ulang halaman lalu simpan kembali."),
    );
}

export async function siteImageInUse(url: string): Promise<boolean> {
  const images = await readSettingsImages();
  return IMAGE_COLUMNS.some((column) => images[column] === url);
}
