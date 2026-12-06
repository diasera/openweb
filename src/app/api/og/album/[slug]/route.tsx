import { ImageResponse } from "next/og";
import { getAlbumBySlug, getApprovedMediaCount, getSettings } from "@/lib/data";
import { OG_CARD_HEIGHT, OG_CARD_WIDTH } from "@/lib/seo";
import { renderOgCard } from "@/lib/og/card";
import { themePrimaryHex } from "@/lib/theme";

export const revalidate = 3600;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const [settings, album] = await Promise.all([
    getSettings(),
    getAlbumBySlug(slug),
  ]);
  const mediaCount = album ? await getApprovedMediaCount(album.id) : 0;
  const primaryHex = themePrimaryHex(settings.theme);

  return new ImageResponse(
    renderOgCard({
      siteName: settings.site_name,
      eyebrow: album ? `Album · ${mediaCount} media` : "Album Galeri",
      title: album ? album.title : `Album ${settings.site_name}`,
      description:
        album?.description ||
        `Koleksi dokumentasi foto & video ${settings.site_name}.`,
      primaryHex,
      logoUrl: settings.logo_url,
    }),
    { width: OG_CARD_WIDTH, height: OG_CARD_HEIGHT },
  );
}
