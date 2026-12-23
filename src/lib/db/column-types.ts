/**
 * Arti kolom yang tidak bisa dibaca dari databasenya: isi `jsonb` dan teks
 * dengan pilihan terbatas. Dipakai `npm run db:types` saat membuat schema.gen.ts.
 */

export type SiteType =
  | "class"
  | "school"
  | "campus"
  | "community"
  | "organization"
  | "business"
  | "portfolio"
  | "other";

/** Tujuan tab ke-4 bilah navigasi publik, dipilih admin di Setting → Identitas. */
export type AppTabSlot = "blog" | "agenda" | "album" | "anggota";

export interface DeviceInfo {
  browser?: string | null;
  browserVersion?: string | null;
  os?: string | null;
  osVersion?: string | null;
  /** Merek dan model. */
  device?: string | null;
  /** mobile | tablet | desktop | … */
  type?: string | null;
}

/** Token tema = kanal RGB, mis. { primary: "0 122 255" }. Diatur di menu Setting. */
export type ThemeTokens = Record<string, string>;

/** Peta izin fitur per admin, mis. { media: true, setting: false }. */
export type FeaturePermissions = Record<string, boolean>;

/** Tautan publik yang diatur sekali, dipakai kaki halaman dan data SEO. */
export type SocialLinks = Partial<
  Record<"instagram" | "youtube" | "tiktok" | "facebook" | "linkedin" | "x", string>
>;

/** Sebutan isi situs, supaya satu template cocok untuk kelas, sekolah, dan organisasi. */
export interface ContentLabels {
  memberSingular?: string;
  memberPlural?: string;
  memberIdentifier?: string;
  memberCoreGroup?: string;
}
