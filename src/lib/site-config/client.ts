/**
 * Entrypoint site-config yang aman untuk Client Components.
 * Jaga file ini bebas dari Zod, server-only, dan dependency khusus Node.
 */
export {
  DEFAULT_CONTENT_LABELS,
  getContentLabels,
  toDisplayLabel,
  usesTemplateName,
} from "./defaults";
export { hasReadableText, resolveHeroContent } from "./hero";
export {
  LOCALE_OPTIONS,
  SITE_CONFIG_LIMITS,
  SITE_SETTINGS_TABS,
  SITE_TYPE_OPTIONS,
  SOCIAL_NETWORKS,
} from "./options";
export type { SiteSettingsTabId } from "./options";
// getSiteOrigin sengaja TIDAK diekspor di sini: fallback env Vercel hanya ada di
// server, sehingga hasilnya di browser berbeda dan memicu hydration mismatch.
// Hitung di Server Component lalu oper sebagai prop.
