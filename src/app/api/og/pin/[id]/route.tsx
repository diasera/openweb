import { ImageResponse } from "next/og";
import { getMediaById, getPinAlbum, getSettings } from "@/lib/data";
import { OG_CARD_HEIGHT, OG_CARD_WIDTH } from "@/lib/seo";
import { mediaDescription, mediaTitle } from "@/lib/seo/media";
import { renderOgCard } from "@/lib/og/card";
import { themePrimaryHex } from "@/lib/theme";

export const revalidate = 3600;

/** Kartu sosial pin; juga thumbnail video di sitemap dan data terstruktur. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [settings, media] = await Promise.all([getSettings(), getMediaById(id)]);
  const { seo } = media
    ? await getPinAlbum(media.album_id, media.id)
    : { seo: {} };
  const kind = media?.type === "video" ? "Video" : "Foto";

  return new ImageResponse(
    renderOgCard({
      siteName: settings.site_name,
      eyebrow: media?.category ? `${kind} · ${media.category}` : kind,
      title: media ? mediaTitle(media, seo) : `Galeri ${settings.site_name}`,
      description: media
        ? mediaDescription(media, settings, seo)
        : `Dokumentasi foto dan video ${settings.site_name}.`,
      primaryHex: themePrimaryHex(settings.theme),
      logoUrl: settings.logo_url,
    }),
    { width: OG_CARD_WIDTH, height: OG_CARD_HEIGHT },
  );
}
