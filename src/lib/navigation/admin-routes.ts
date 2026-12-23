/**
 * Registry rute & metadata navigasi admin yang ringan (tanpa ketergantungan
 * media-formats/registry) agar chrome & skeleton rute publik tidak menarik
 * 565 baris registry format unggahan ke root bundle.
 */
import type { SkeletonLayoutId } from "@/lib/navigation/app-routes";
import type { SiteSettingsTabId } from "@/lib/site-config/options";

// Fitur admin — sumber tunggal untuk menu, guard route, & editor izin admin.
export const ADMIN_FEATURES = [
  "stats",
  "pesan",
  "media",
  "anggota",
  "blog",
  "agenda",
  "music",
  "pengunjung",
  "admin",
  "setting",
] as const;
export type AdminFeature = (typeof ADMIN_FEATURES)[number];

export const ADMIN_FEATURE_META: Record<
  AdminFeature,
  { label: string; ownerOnly: boolean; href: string; skeleton: SkeletonLayoutId }
> = {
  stats: { label: "Ringkasan", ownerOnly: false, href: "/profil", skeleton: "hub" },
  pesan: { label: "Pesan", ownerOnly: false, href: "/profil/pesan", skeleton: "admin-list" },
  media: { label: "Media", ownerOnly: false, href: "/profil/media", skeleton: "admin-grid" },
  anggota: { label: "Anggota", ownerOnly: false, href: "/profil/anggota", skeleton: "admin-list" },
  blog: { label: "Blog", ownerOnly: false, href: "/profil/blog", skeleton: "admin-list" },
  agenda: { label: "Agenda", ownerOnly: false, href: "/profil/agenda", skeleton: "admin-list" },
  music: { label: "Musik", ownerOnly: false, href: "/profil/music", skeleton: "admin-list" },
  pengunjung: {
    label: "Pengunjung",
    ownerOnly: false,
    href: "/profil/pengunjung",
    skeleton: "admin-list",
  },
  admin: { label: "Admin", ownerOnly: true, href: "/profil/admin", skeleton: "admin-list" },
  setting: { label: "Pengaturan", ownerOnly: true, href: "/profil/setting", skeleton: "admin-form" },
};

export const ADMIN_AUTH_PATHS = {
  login: "/profil/login",
  setup: "/profil/setup",
} as const;

export function adminFeatureHref(feature: AdminFeature): string {
  return ADMIN_FEATURE_META[feature].href;
}

/** Tab filter tertentu pada daftar admin (?status=…), sama dengan href AdminTabs. */
export function adminFilterHref(feature: AdminFeature, status: string): string {
  return `${adminFeatureHref(feature)}?status=${encodeURIComponent(status)}`;
}

/** Tautan ke salah satu tab Pengaturan. */
export function adminSettingsHref(tab: SiteSettingsTabId): string {
  return `${adminFeatureHref("setting")}?tab=${tab}`;
}

const ADMIN_CHILD_FEATURES = ADMIN_FEATURES.filter(
  (feature): feature is Exclude<AdminFeature, "stats"> => feature !== "stats",
);

/** Alias lawas di bawah `/profil` yang dialihkan ke dasbor (lihat next.config.ts). */
const ADMIN_LEGACY_PATHS = ["/profil/ringkasan"] as const;

/**
 * Seluruh path yang dimiliki area admin/auth di bawah `/profil`.
 * Dipakai guard route, robots, dan generator slug agar daftar route tidak drift.
 */
export const ADMIN_MANAGED_PATHS: readonly string[] = [
  ...Object.values(ADMIN_AUTH_PATHS),
  ...ADMIN_LEGACY_PATHS,
  ...ADMIN_CHILD_FEATURES.map(adminFeatureHref),
];

function matchesPath(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

/** Benar hanya untuk route pengelolaan admin, bukan /profil atau profil anggota. */
export function isAdminProfileRoute(pathname: string): boolean {
  return ADMIN_MANAGED_PATHS.some((path) => matchesPath(pathname, path));
}

export function isAdminAuthRoute(pathname: string): boolean {
  return Object.values(ADMIN_AUTH_PATHS).some((path) =>
    matchesPath(pathname, path),
  );
}

export interface AdminRouteNavigation {
  title: string;
  backHref: string;
  /** Kerangka pemuatan child view ini. */
  skeleton: SkeletonLayoutId;
}

/** Sub-halaman moderasi di bawah fitur Media (bukan fitur izin tersendiri). */
export const MEDIA_ADMIN_SECTIONS = {
  album: { href: "/profil/media/album", title: "Album" },
  komentar: { href: "/profil/media/komentar", title: "Komentar" },
} as const;

/** Editor "Edit postingan" sebuah pin (media + detail). */
export function adminMediaEditHref(mediaId: string): `/profil/media/${string}/edit` {
  return `/profil/media/${mediaId}/edit`;
}

/** Editor artikel blog; tanpa id = tulis artikel baru. */
export function adminBlogEditorHref(postId?: string): `/profil/blog/${string}` {
  return `/profil/blog/${postId ?? "new"}`;
}

/**
 * Sumber tunggal judul, hierarki, dan kerangka pemuatan child view admin
 * (Kapsul Atas + RouteSkeleton).
 */
export function getAdminRouteNavigation(
  pathname: string,
): AdminRouteNavigation | null {
  const feature = ADMIN_CHILD_FEATURES.find((item) =>
    matchesPath(pathname, adminFeatureHref(item)),
  );
  if (!feature) return null;

  if (pathname === adminBlogEditorHref()) {
    return { title: "Tulis Artikel", backHref: adminFeatureHref("blog"), skeleton: "admin-editor" };
  }
  if (feature === "blog" && pathname !== adminFeatureHref("blog")) {
    return { title: "Edit Artikel", backHref: adminFeatureHref("blog"), skeleton: "admin-editor" };
  }
  if (feature === "media" && pathname !== adminFeatureHref("media")) {
    const section = Object.values(MEDIA_ADMIN_SECTIONS).find((item) =>
      matchesPath(pathname, item.href),
    );
    if (section) {
      return { title: section.title, backHref: adminFeatureHref("media"), skeleton: "admin-list" };
    }
    return { title: "Edit Postingan", backHref: adminFeatureHref("media"), skeleton: "admin-editor" };
  }

  const meta = ADMIN_FEATURE_META[feature];
  return { title: meta.label, backHref: "/profil", skeleton: meta.skeleton };
}

// Fitur yang boleh diberikan owner ke admin biasa (owner-only dikecualikan).
export const ASSIGNABLE_FEATURES: AdminFeature[] = ADMIN_FEATURES.filter(
  (feature) => !ADMIN_FEATURE_META[feature].ownerOnly,
);
