"use server";

import { revalidatePath, updateTag } from "next/cache";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import {
  type ManagedImageAsset,
  removeManagedImagesIfUnused,
  resolveManagedImageFromForm,
} from "@/lib/assets/managed-images";
import { requireFeature } from "@/lib/auth";
import { adminFeatureHref, UPLOAD_LIMITS } from "@/lib/constants";
import { readPhotoDimensions } from "@/lib/media-editor/image";
import { normalizeMediaDimensions } from "@/lib/media/display";
import { saveStorageKey } from "@/lib/secrets";
import { revalidateSeoIndexes } from "@/lib/seo/revalidate";
import {
  parseSiteSectionFormData,
  SITE_HERO_IMAGE_FIELD,
  SITE_IMAGE_FIELDS,
  type SiteSettingsSection,
  toSiteSectionUpdate,
} from "@/lib/site-config";
import { opensStorage } from "@/lib/storage";
import { isStorageKey, NOT_A_STORAGE_KEY } from "@/lib/storage/access.mts";
import { attempt } from "@/lib/store/job";
import {
  readSettingsImages,
  saveSettings,
  type SettingsImages,
  siteImageInUse,
} from "@/lib/store/site";

/** Gambar milik tiap tab; upload & GC hanya menyentuh field section aktif. */
const SECTION_IMAGE_FIELDS: Record<SiteSettingsSection, (typeof SITE_IMAGE_FIELDS)[number][]> = {
  identity: SITE_IMAGE_FIELDS.filter(
    (field) => field.kind === "site-logo" || field.kind === "site-favicon",
  ),
  home: [SITE_HERO_IMAGE_FIELD],
  seo: SITE_IMAGE_FIELDS.filter((field) => field.kind === "site-seo"),
  contact: [],
};

function hasDimensionInput(value: FormDataEntryValue | null): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

type HeroDimensionPlan =
  | { ok: true; columns: Record<string, number | null>; uploadDimensions: { width: number; height: number } | null }
  | { ok: false; error: string };

/**
 * Dimensi hero (satu-satunya gambar dengan kolom width/height): ukur file
 * baru di server, tolak simpan bila dimensi belum diketahui, dan backfill
 * baris lama yang belum punya metadata ukuran.
 */
async function planHeroDimensions(
  formData: FormData,
  current: SettingsImages,
): Promise<HeroDimensionPlan> {
  const heroFile = formData.get(SITE_HERO_IMAGE_FIELD.formKey);
  const heroTicket = formData.get(`${SITE_HERO_IMAGE_FIELD.formKey}_ticket`);
  const hasHeroFile = heroFile instanceof File && heroFile.size > 0;
  const hasHeroTicket =
    typeof heroTicket === "string" && heroTicket.trim().length > 0;
  const hasNewHero = hasHeroFile || hasHeroTicket;
  const removesHero = formData.get(`${SITE_HERO_IMAGE_FIELD.formKey}_remove`) === "1";
  const rawWidth = formData.get(SITE_HERO_IMAGE_FIELD.widthColumn);
  const rawHeight = formData.get(SITE_HERO_IMAGE_FIELD.heightColumn);
  const currentDimensions = normalizeMediaDimensions(
    current.hero_image_width,
    current.hero_image_height,
    UPLOAD_LIMITS.mediaMaxDimension,
  );
  let dimensions = normalizeMediaDimensions(rawWidth, rawHeight, UPLOAD_LIMITS.mediaMaxDimension);

  if (hasHeroFile) {
    try {
      const measured = await readPhotoDimensions(heroFile);
      dimensions = normalizeMediaDimensions(
        measured.width,
        measured.height,
        UPLOAD_LIMITS.mediaMaxDimension,
      );
    } catch {
      return {
        ok: false,
        error: "Dimensi file hero tidak dapat diverifikasi. Pilih atau edit ulang gambar lalu coba lagi.",
      };
    }
  }

  const needsDimensions =
    hasNewHero ||
    (!removesHero &&
      Boolean(current.hero_image_url) &&
      (hasDimensionInput(rawWidth) || hasDimensionInput(rawHeight) || !currentDimensions));
  if (needsDimensions && !dimensions) {
    return {
      ok: false,
      error:
        "Dimensi hero belum tersedia. Tunggu pratinjau selesai dimuat, atau pilih/edit ulang gambar lalu simpan kembali.",
    };
  }

  // Backfill baris lama yang belum punya dimensi hero tersimpan.
  const backfill: Record<string, number | null> = {};
  if (dimensions && !hasNewHero && !removesHero && !currentDimensions && current.hero_image_url) {
    backfill[SITE_HERO_IMAGE_FIELD.widthColumn] = dimensions.width;
    backfill[SITE_HERO_IMAGE_FIELD.heightColumn] = dimensions.height;
  }
  return { ok: true, columns: backfill, uploadDimensions: dimensions };
}

/** Identitas, tema, dan hero dibaca root layout: seluruh halaman ikut segar. */
function revalidateSettings() {
  updateTag("settings");
  revalidatePath("/", "layout");
  // Canonical URL dan sakelar indexing menentukan isi robots/sitemap/feed/ads.txt.
  revalidatePath("/robots.txt");
  revalidatePath("/manifest.webmanifest");
  revalidatePath("/ads.txt");
  revalidateSeoIndexes();
}

/**
 * Pusat persistensi Setting: satu alur (validasi -> cek konkurensi -> upload ->
 * GC -> revalidasi) yang dipanggil tipis oleh action per-tab. Parsing &
 * transformasi kolom ada di site-config/schema.ts, bukan di sini.
 */
async function persistSiteSection(
  section: SiteSettingsSection,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireFeature("setting");

  const parsed = parseSiteSectionFormData(section, formData);
  if (!parsed.success) {
    return { error: validationErrorMessage(parsed, "Konfigurasi tidak valid.") };
  }

  const current = await attempt(
    "settings:load",
    "Gagal membaca konfigurasi website.",
    readSettingsImages,
  );
  if (!current.ok) return { error: current.error };

  const hero = section === "home" ? await planHeroDimensions(formData, current.data) : null;
  if (hero && !hero.ok) return { error: hero.error };

  const images: Record<string, string | null> = {};
  const imageDimensions: Record<string, number | null> = { ...(hero?.ok ? hero.columns : {}) };
  const uploadedAssets: ManagedImageAsset[] = [];
  const sectionFields = SECTION_IMAGE_FIELDS[section];

  for (const field of sectionFields) {
    const isHero = field === SITE_HERO_IMAGE_FIELD;
    const uploaded = await resolveManagedImageFromForm(
      field.kind,
      formData,
      field.formKey,
      admin.id,
    );
    if (!uploaded.ok) {
      await removeManagedImagesIfUnused(uploadedAssets, siteImageInUse);
      return { error: uploaded.error };
    }
    if (uploaded.asset) {
      uploadedAssets.push(uploaded.asset);
      images[field.column] = uploaded.asset.url;
      if (isHero) {
        const dimensions = hero?.ok ? hero.uploadDimensions : null;
        imageDimensions[SITE_HERO_IMAGE_FIELD.widthColumn] = dimensions?.width ?? null;
        imageDimensions[SITE_HERO_IMAGE_FIELD.heightColumn] = dimensions?.height ?? null;
      }
    } else if (formData.get(`${field.formKey}_remove`) === "1") {
      images[field.column] = null;
      if (isHero) {
        imageDimensions[SITE_HERO_IMAGE_FIELD.widthColumn] = null;
        imageDimensions[SITE_HERO_IMAGE_FIELD.heightColumn] = null;
      }
    }
  }

  const settings = { ...toSiteSectionUpdate(section, parsed.data), ...images, ...imageDimensions };
  const saved = await attempt("settings:save", "Gagal menyimpan konfigurasi website.", () =>
    saveSettings(settings, current.data.updated_at),
  );
  if (!saved.ok) {
    await removeManagedImagesIfUnused(uploadedAssets, siteImageInUse);
    return { error: saved.error };
  }

  const replacedAssets = sectionFields.flatMap((field) => {
    const previousUrl = current.data[field.column];
    const nextUrl = Object.hasOwn(images, field.column) ? images[field.column] : previousUrl;
    return previousUrl && previousUrl !== nextUrl
      ? [{ kind: field.kind, url: previousUrl } satisfies ManagedImageAsset]
      : [];
  });
  await removeManagedImagesIfUnused(replacedAssets, siteImageInUse);
  return finishAction(saved, revalidateSettings);
}

/** Action tipis per-tab Setting; tiap tab memakai form & tombol simpannya sendiri. */
export async function saveIdentitySettings(formData: FormData): Promise<ActionResult> {
  return persistSiteSection("identity", formData);
}

export async function saveHomeSettings(formData: FormData): Promise<ActionResult> {
  return persistSiteSection("home", formData);
}

export async function saveSeoSettings(formData: FormData): Promise<ActionResult> {
  return persistSiteSection("seo", formData);
}

export async function saveContactSettings(formData: FormData): Promise<ActionResult> {
  return persistSiteSection("contact", formData);
}

/**
 * Pasang kunci unggahan. Dicoba dulu ke penyimpanannya, jadi kunci proyek lain
 * atau yang salah salin langsung ketahuan. Nilainya tidak pernah dikirim balik.
 */
export async function saveUploadKey(formData: FormData): Promise<ActionResult> {
  await requireFeature("setting");
  const key = String(formData.get("storage_key") ?? "").trim();
  if (!isStorageKey(key)) return { error: NOT_A_STORAGE_KEY };

  const opened = await attempt(
    "settings:upload-key",
    "Supabase sedang tidak bisa dihubungi. Coba lagi sebentar lagi.",
    () => opensStorage(key),
  );
  if (!opened.ok) return { error: opened.error };
  if (!opened.data) {
    return {
      error: "Supabase menolak kunci itu. Pastikan kuncinya dibuat di proyek yang sama dengan database situs ini.",
    };
  }
  const saved = await attempt("settings:upload-key", "Gagal menyimpan kunci.", () =>
    saveStorageKey(key),
  );
  return finishAction(saved, () => {
    revalidatePath(adminFeatureHref("setting"));
    revalidatePath("/profil");
  });
}
