import type { MetadataRoute } from "next";
import type { MediaRow, SiteSettingsRow } from "@/lib/types/database";
import { namedUploader } from "@/lib/media/metadata";
import { shortName } from "@/lib/members/names";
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

/** Judul atau caption, lalu nomor urut di album; `null` bila pin tidak punya keduanya. */
function namedTitle(media: MediaSeoFields, context: MediaSeoContext): string | null {
  const explicit = media.title?.trim() || plainText(media.caption, 70);
  if (explicit) return explicit;
  if (!context.albumPosition) return null;
  const album = context.albumTitle?.trim();
  return `${kindLabel(media)} ke-${context.albumPosition}${album ? ` · ${album}` : ""}`;
}

/**
 * Judul tunggal sebuah pin untuk <title>, h1, breadcrumb, data terstruktur,
 * dan sitemap. Pin tanpa judul/caption dulu berjudul "Foto Kegiatan ·
 * tanggal", sehingga beberapa pin di hari yang sama kembar di hasil
 * pencarian. Kini judulnya memakai urutan di album, atau kategori, pengunggah,
 * tanggal, dan jam.
 */
export function mediaTitle(media: MediaSeoFields, context: MediaSeoContext = {}): string {
  const named = namedTitle(media, context);
  if (named) return named;
  const category = media.category?.trim();
  const uploader = media.uploader_name?.trim();
  const subject = `${kindLabel(media)}${category ? ` ${category}` : ""}${uploader ? ` dari ${uploader}` : ""}`;
  return `${subject} · ${formatSiteDateTime(media.created_at)}`;
}

/**
 * Sebutan singkat pin untuk layar sempit (kapsul atas, kartu Berikutnya).
 * Tanpa tanggal dan jam, jadi tidak dijamin unik: jangan dipakai untuk SEO.
 */
export function pinLabel(media: MediaSeoFields, context: MediaSeoContext = {}): string {
  const named = namedTitle(media, context);
  if (named) return named;
  const subject = media.category?.trim() || kindLabel(media);
  const uploader = namedUploader(media.uploader_name);
  return uploader ? `${subject} dari ${shortName(uploader)}` : subject;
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
