import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/data";
import { getHomeSeoDescription } from "@/lib/seo";
import { siteIcon } from "@/lib/site-config";
import { themeBackgroundHex } from "@/lib/theme";
import { SHARE_TARGET } from "@/lib/pwa/share-target";

export const revalidate = 3600;

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getSettings();
  const icon = siteIcon(settings);
  const background = themeBackgroundHex(settings.theme).light;
  return {
    // Nama aplikasi terpasang = Nama website, sama dengan judul tab dan island.
    // Nama alternatif khusus structured data mesin pencari.
    name: settings.site_name,
    short_name: settings.site_name,
    description: getHomeSeoDescription(settings),
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    categories: ["social", "lifestyle", "photo"],
    background_color: background,
    theme_color: background,
    lang: settings.locale,
    icons: [
      ...(icon.endsWith(".svg")
        ? [{ src: icon, sizes: "any", type: "image/svg+xml" }]
        : []),
      { src: "/api/pwa/192", sizes: "192x192", type: "image/png" },
      { src: "/api/pwa/512", sizes: "512x512", type: "image/png" },
      {
        src: "/api/pwa/maskable",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "Beranda", url: "/" },
      { name: "Galeri", url: "/galeri" },
      { name: "Buat Pin", url: "/buat" },
      { name: "Agenda", url: "/agenda" },
    ],
    share_target: {
      action: SHARE_TARGET.action,
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        files: [{ name: SHARE_TARGET.fileField, accept: ["image/*", "video/*"] }],
      },
    },
  };
}
