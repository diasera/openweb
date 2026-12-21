import type { MetadataRoute } from "next";
import type { MediaRow, SiteSettingsRow } from "@/lib/types/database";
import { plainText } from "@/lib/utils/reading-time";
import { formatSiteDate, formatSiteDateTime } from "@/lib/utils/time";
import { absoluteUrl, PIN_OG_CARD_PATH } from "./index";
import { xmlEscape } from "./xml";

/** Konteks album yang membuat pin tanpa judul/caption tetap punya judul unik. */
export interface MediaSeoContext {
  albumTitle?: string | null;
  /** Urutan pin di albumnya, 1 = yang paling awal diunggah. */
  albumPosition?: number | null;
}

type MediaSeoFields = Pick<
  MediaRow,
  "title" | "caption" | "type" | "category" | "created_at"
> &
  Partial<Pick<MediaRow, "uploader_name">>;

type SitemapVideo = NonNullable<MetadataRoute.Sitemap[number]["videos"]>[number];

function kindLabel(media: Pick<MediaRow, "type">) {
  return media.type === "video" ? "Video" : "Foto";
}

/**
 * Judul tunggal sebuah pin untuk <title>, h1, breadcrumb, data terstruktur,
 * dan sitemap. Pin tanpa judul/caption dulu berjudul "Foto Kegiatan ·
 * tanggal", sehingga beberapa pin di hari yang sama kembar di hasil
 * pencarian. Kini judulnya memakai urutan di album, atau kategori, pengunggah,
 * tanggal, dan jam.
 */
export function mediaTitle(media: MediaSeoFields, context: MediaSeoContext = {}): string {
  const explicit = media.title?.trim() || plainText(media.caption, 70);
  if (explicit) return explicit;
  const kind = kindLabel(media);
  if (context.albumPosition) {
    const album = context.albumTitle?.trim();
    return `${kind} ke-${context.albumPosition}${album ? ` · ${album}` : ""}`;
  }
  const category = media.category?.trim();
  const uploader = media.uploader_name?.trim();
  const subject = `${kind}${category ? ` ${category}` : ""}${uploader ? ` dari ${uploader}` : ""}`;
  return `${subject} · ${formatSiteDateTime(media.created_at)}`;
}

/** Deskripsi unik sebuah pin; caption tetap paling diutamakan. */
export function mediaDescription(
  media: MediaSeoFields,
  settings: Pick<SiteSettingsRow, "site_name">,
  context: MediaSeoContext = {},
): string {
  const caption = plainText(media.caption, 170);
  if (caption) return caption;
  const title = media.title?.trim();
  const position = !title && context.albumPosition ? ` ke-${context.albumPosition}` : "";
  const category = media.category?.trim();
  const album = context.albumTitle?.trim();
  const uploader = media.uploader_name?.trim();
  const subject = [
    `${kindLabel(media).toLowerCase()}${position}`,
    category ? `kategori ${category}` : null,
    album ? `dalam album ${album}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  // Jam hanya dibutuhkan bila tidak ada judul maupun urutan album pembeda.
  const when =
    title || position
      ? formatSiteDate(media.created_at)
      : formatSiteDateTime(media.created_at);
  const sentence = `${subject}, diunggah${uploader ? ` oleh ${uploader}` : ""} pada ${when}`;
  const lead = title
    ? `${title} — ${sentence}`
    : `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`;
  return `${lead}. Dokumentasi ${settings.site_name}.`;
}

/**
 * Nomor urut tiap pin dalam satu album, dihitung dari yang paling awal
 * diunggah sehingga pin baru tidak menggeser nomor pin lama.
 */
export function albumPositions(
  peers: ReadonlyArray<Pick<MediaRow, "id" | "created_at">>,
): Map<string, number> {
  const ordered = peers.toSorted(
    (a, b) =>
      Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id),
  );
  return new Map(ordered.map((peer, index) => [peer.id, index + 1]));
}

/** Kartu sosial pin; juga thumbnail video untuk sitemap dan data terstruktur. */
export function pinSocialCardPath(id: string): string {
  return `${PIN_OG_CARD_PATH}/${id}`;
}

/**
 * Entri video sitemap untuk pin video. Teks di-escape di sini karena generator
 * sitemap Next menulis nilainya apa adanya ke XML.
 */
export function mediaSitemapVideo(
  media: MediaSeoFields & Pick<MediaRow, "id" | "url">,
  settings: Pick<SiteSettingsRow, "site_name" | "site_url">,
  context: MediaSeoContext = {},
): SitemapVideo | undefined {
  if (media.type !== "video" || !media.url) return undefined;
  return {
    title: xmlEscape(mediaTitle(media, context)),
    description: xmlEscape(mediaDescription(media, settings, context)),
    thumbnail_loc: xmlEscape(absoluteUrl(pinSocialCardPath(media.id), settings)),
    content_loc: xmlEscape(absoluteUrl(media.url, settings)),
    publication_date: media.created_at,
  };
}
