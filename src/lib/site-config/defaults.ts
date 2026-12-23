import {
  DEFAULT_APP_TAB_SLOT,
  normalizeAppTabSlot,
} from "@/lib/navigation/app-routes";
import type {
  ContentLabels,
  SiteSettingsRow,
} from "@/lib/db/rows";

const DEFAULT_SITE_NAME = "Ruang Bersama";

/** Situs yang belum diberi nama sendiri; hanya di situ lambang bawaan tampil. */
export const usesTemplateName = (name: string): boolean => name.trim() === DEFAULT_SITE_NAME;

export const DEFAULT_SITE_DESCRIPTION =
  "Ruang digital untuk berbagi profil, kegiatan, karya, artikel, dan informasi terbaru.";

export const DEFAULT_CONTENT_LABELS: Required<ContentLabels> = {
  memberSingular: "anggota",
  memberPlural: "anggota",
  memberIdentifier: "Nomor identitas",
  memberCoreGroup: "Pengurus",
};

export const DEFAULT_SITE_CONFIG = {
  site_name: DEFAULT_SITE_NAME,
  site_type: "community",
  locale: "id-ID",
  description: DEFAULT_SITE_DESCRIPTION,
  seo_indexing_enabled: true,
  google_adsense_auto_ads: false,
  content_labels: DEFAULT_CONTENT_LABELS,
  nav_tab: DEFAULT_APP_TAB_SLOT,
} satisfies Pick<
  SiteSettingsRow,
  | "site_name"
  | "site_type"
  | "locale"
  | "description"
  | "seo_indexing_enabled"
  | "google_adsense_auto_ads"
  | "content_labels"
  | "nav_tab"
>;

export function getContentLabels(
  settings: Pick<SiteSettingsRow, "content_labels">,
): Required<ContentLabels> {
  return {
    memberSingular:
      settings.content_labels?.memberSingular?.trim() ||
      DEFAULT_CONTENT_LABELS.memberSingular,
    memberPlural:
      settings.content_labels?.memberPlural?.trim() ||
      DEFAULT_CONTENT_LABELS.memberPlural,
    memberIdentifier:
      settings.content_labels?.memberIdentifier?.trim() ||
      DEFAULT_CONTENT_LABELS.memberIdentifier,
    memberCoreGroup:
      settings.content_labels?.memberCoreGroup?.trim() ||
      DEFAULT_CONTENT_LABELS.memberCoreGroup,
  };
}

export function toDisplayLabel(value: string, locale = "id-ID") {
  const normalized = value.trim();
  if (!normalized) return normalized;
  const [first, ...rest] = Array.from(normalized);
  return `${first?.toLocaleUpperCase(locale) ?? ""}${rest.join("")}`;
}

/** Melengkapi pengaturan dari simpanan versi sebelumnya, yang belum mengenal kolom baru. */
export function normalizeSiteSettings(settings: SiteSettingsRow): SiteSettingsRow {
  const legacy = settings as Partial<SiteSettingsRow>;
  return {
    ...settings,
    site_name: legacy.site_name?.trim() || DEFAULT_SITE_CONFIG.site_name,
    site_type: legacy.site_type || DEFAULT_SITE_CONFIG.site_type,
    locale: legacy.locale || DEFAULT_SITE_CONFIG.locale,
    description: legacy.description ?? DEFAULT_SITE_CONFIG.description,
    content_labels: getContentLabels(settings),
    nav_tab: normalizeAppTabSlot(legacy.nav_tab),
    seo_indexing_enabled: legacy.seo_indexing_enabled !== false,
    google_adsense_auto_ads: legacy.google_adsense_auto_ads === true,
    hero_badge: legacy.hero_badge ?? null,
    hero_show_title: legacy.hero_show_title !== false,
    hero_image_width: legacy.hero_image_width ?? null,
    hero_image_height: legacy.hero_image_height ?? null,
    contact_phone: legacy.contact_phone ?? null,
    contact_address: legacy.contact_address ?? null,
    bing_site_verification: legacy.bing_site_verification ?? null,
  };
}
