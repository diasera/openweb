import { ImageResponse } from "next/og";
import { getSettings } from "@/lib/data";
import { getCommunityWrapped } from "@/lib/wrapped";
import { OG_CARD_HEIGHT, OG_CARD_WIDTH } from "@/lib/seo";
import { renderOgCard } from "@/lib/og/card";
import { themePrimaryHex } from "@/lib/theme";

export const revalidate = 1800;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawYear = searchParams.get("tahun");
  const parsedYear = rawYear ? Number.parseInt(rawYear, 10) : null;
  const year =
    parsedYear && Number.isFinite(parsedYear) && parsedYear >= 1990 && parsedYear <= 2100
      ? parsedYear
      : null;

  const [settings, wrapped] = await Promise.all([
    getSettings(),
    getCommunityWrapped(year),
  ]);
  const primaryHex = themePrimaryHex(settings.theme);

  return new ImageResponse(
    renderOgCard({
      siteName: settings.site_name,
      eyebrow: `Kilas Balik · ${wrapped.periodLabel}`,
      title: wrapped.year
        ? `Perjalanan ${settings.site_name} sepanjang ${wrapped.year}`
        : `Kilas Balik ${settings.site_name}`,
      description: `${wrapped.totals.media} momen galeri · ${wrapped.totals.posts} artikel · ${wrapped.totals.events} agenda · ${wrapped.totals.messages} pesan`,
      primaryHex,
      logoUrl: settings.logo_url,
    }),
    { width: OG_CARD_WIDTH, height: OG_CARD_HEIGHT },
  );
}
