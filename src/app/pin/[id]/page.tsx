import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getApprovedMedia,
  getComments,
  getContentReactions,
  getMediaById,
  getMediaSlides,
  getPinAlbum,
  getPinNeighbors,
  getSettings,
} from "@/lib/data";
import { PageShell } from "@/components/public/page-shell";
import { PageActions } from "@/components/public/page-actions";
import { MediaGrid } from "@/components/public/media-grid";
import { PinPanel } from "@/components/public/pin/pin-panel";
import { PinStage } from "@/components/public/pin/pin-stage";
import { getPinMusic } from "@/lib/data/music";
import { getMentionedMembersForMedia } from "@/lib/members/activity";
import { slidePreviewUrl } from "@/lib/media/slides";
import { JsonLd } from "@/components/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo";
import {
  mediaDescription,
  mediaTitle,
  pinLabel,
  pinSocialCardPath,
} from "@/lib/seo/media";
import {
  breadcrumbStructuredData,
  mediaStructuredData,
} from "@/lib/seo/structured-data";
import { formatSiteDate } from "@/lib/utils/time";

export const revalidate = 30;

/**
 * Pin dirender saat pertama dibuka lalu disimpan. Tanpa daftar (walau kosong)
 * Next merender ulang di setiap kunjungan dan Pin berikutnya tidak bisa
 * disiapkan utuh sebelum digeser.
 */
export function generateStaticParams() {
  return [];
}

const RELATED_LIMIT = 6;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const [media, settings] = await Promise.all([
    getMediaById(id),
    getSettings(),
  ]);
  if (!media) {
    return buildPageMetadata(settings, {
      title: "Pin tidak ditemukan",
      description: `Dokumentasi foto dan video ${settings.site_name}.`,
      path: `/pin/${id}`,
      noIndex: true,
    });
  }
  const { seo } = await getPinAlbum(media.album_id, media.id);
  return buildPageMetadata(settings, {
    title: mediaTitle(media, seo),
    description: mediaDescription(media, settings, seo),
    path: `/pin/${id}`,
    // Video belum punya poster, jadi kartu Pin menjadi gambar pratinjaunya.
    image: media.type === "photo" ? media.url : pinSocialCardPath(media.id),
  });
}

/** Pin lain: utamakan kategori sama, sisanya diisi yang terbaru. */
function pickRelatedMedia(
  pool: Awaited<ReturnType<typeof getApprovedMedia>>,
  currentId: string,
  category: string | null,
) {
  const others = pool.filter((item) => item.id !== currentId);
  const sameCategory = others.filter((item) => item.category === category);
  const fallback = others.filter((item) => item.category !== category);
  return [...sameCategory, ...fallback].slice(0, RELATED_LIMIT);
}

export default async function PinPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [media, settings] = await Promise.all([
    getMediaById(id),
    getSettings(),
  ]);
  if (!media) notFound();
  const [
    comments,
    recentMedia,
    { album, seo },
    slides,
    neighbors,
    mentionedMembers,
    reactions,
    pinMusic,
  ] = await Promise.all([
    getComments(media.id),
    getApprovedMedia({ limit: 12 }),
    getPinAlbum(media.album_id, media.id),
    getMediaSlides(media),
    getPinNeighbors(media.id),
    getMentionedMembersForMedia(media),
    getContentReactions("media", media.id),
    getPinMusic(media.id),
  ]);

  const mediaSchema = mediaStructuredData(settings, media, seo);
  const related = pickRelatedMedia(recentMedia, media.id, media.category);
  const title = mediaTitle(media, seo);

  return (
    <PageShell
      bleed
      header={{
        variant: "sub",
        title: pinLabel(media, seo),
        backHref: album ? `/album/${album.slug}` : "/galeri",
        right: (
          <PageActions
            share={{ title }}
            story={{
              kind: "pin",
              siteName: settings.site_name,
              title,
              caption: media.caption,
              uploader: media.uploader_name,
              dateLabel: formatSiteDate(media.created_at),
              category: media.category,
              imageUrl: slidePreviewUrl(media),
              filename: `pin-${media.id.slice(0, 8)}`,
            }}
          />
        ),
      }}
    >
      <JsonLd
        data={[
          breadcrumbStructuredData(settings, [
            { name: "Beranda", path: "/" },
            { name: "Galeri", path: "/galeri" },
            { name: title, path: `/pin/${media.id}` },
          ]),
          ...(mediaSchema ? [mediaSchema] : []),
        ]}
      />
      <PinStage
        pinId={media.id}
        title={title}
        slides={slides}
        neighbors={neighbors}
        videoMuted={Boolean(pinMusic)}
      >
        <PinPanel
          media={media}
          title={title}
          album={album}
          music={pinMusic}
          members={mentionedMembers}
          reactions={reactions}
          comments={comments}
          settings={settings}
        />

        {related.length > 0 && (
          <section aria-label="Pin lainnya" className="cv-auto mt-7">
            <h2 className="font-display mb-3 text-title2 font-bold">
              Pin Lainnya
            </h2>
            {/* Masonry (bukan grid baris) agar rasio asli tidak meninggalkan celah. */}
            <MediaGrid items={related} density="panel" />
          </section>
        )}
      </PinStage>
    </PageShell>
  );
}
