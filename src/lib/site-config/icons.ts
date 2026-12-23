import type { SiteSettingsRow } from "@/lib/db/rows";
import { usesTemplateName } from "./defaults";

type IconSettings = Pick<SiteSettingsRow, "favicon_url" | "site_name">;

/** Huruf depan nama situs di atas warna temanya, digambar `/api/pwa/[size]`. */
const INITIAL_ICON = "/api/pwa/192";

/** Ikon tab. Lambang bawaan tidak pernah tampil di situs yang sudah diberi nama. */
export const siteIcon = ({ favicon_url, site_name }: IconSettings): string =>
  favicon_url || (usesTemplateName(site_name) ? "/icon.svg" : INITIAL_ICON);

/** Ikon layar utama. Sebagian ponsel tidak membaca SVG, jadi selalu gambar biasa. */
export const siteTouchIcon = ({ favicon_url }: Pick<IconSettings, "favicon_url">): string =>
  favicon_url || INITIAL_ICON;
