import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import {
  getApprovedMedia,
  getComments,
  getContentReactions,
  getMediaById,
  getMediaSlides,
  getPinAlbum,
  getSettings,
} from "@/lib/data";
import { PageShell } from "@/components/public/page-shell";
import { PageActions } from "@/components/public/page-actions";
import { PinComments } from "@/components/public/pin-comments";
import { MediaGrid } from "@/components/public/media-grid";
import { MentionedMembers } from "@/components/public/mentioned-members";
import { PinMusicButton } from "@/components/public/music/pin-music-button";
import { getPinMusic } from "@/lib/data/music";
import { ReactionBar } from "@/components/public/reaction-bar";
import { getMentionedMembersForMedia } from "@/lib/members/activity";
import { slidePreviewUrl } from "@/lib/media/slides";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { MediaCarousel } from "@/components/ui/media-carousel";
import { Chip } from "@/components/ui/chip";
import { RelativeTime } from "@/components/ui/relative-time";
import { MotionLink, SharedMorph } from "@/components/motion";
import {
  MEDIA_ASPECT_LIMITS,
  mediaDisplayAspectRatio,
} from "@/lib/media/display";
import { JsonLd } from "@/components/seo/json-ld";
import { buildPageMetadata } from "@/lib/seo";
import { mediaDescription, mediaTitle, pinSocialCardPath } from "@/lib/seo/media";
import {
  breadcrumbStructuredData,
  mediaStructuredData,
} from "@/lib/seo/structured-data";
import { formatSiteDate } from "@/lib/utils/time";
import { buildQueryHref } from "@/lib/utils/url";

export const revalidate = 30;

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
    { comments, total: commentTotal },
    recentMedia,
    { album, peers: albumPeers, positions, seo },
    slides,
    mentionedMembers,
    reactions,
    pinMusic,
  ] = await Promise.all([
    getComments(media.id),
    getApprovedMedia({ limit: 12 }),
    getPinAlbum(media.album_id, media.id),
    getMediaSlides(media),
    getMentionedMembersForMedia(media),
    getContentReactions("media", media.id),
    getPinMusic(media.id),
  ]);
  const albumIndex = albumPeers.findIndex((item) => item.id === media.id);
  const prevPin = albumIndex > 0 ? albumPeers[albumIndex - 1] ?? null : null;
  const nextPin =
    albumIndex >= 0 && albumIndex < albumPeers.length - 1
      ? albumPeers[albumIndex + 1] ?? null
      : null;
  // Nama album sudah tampil di chip Album, jadi label tetangga cukup nomornya.
  const peerTitle = (peer: (typeof albumPeers)[number]) =>
    mediaTitle(peer, { albumPosition: positions.get(peer.id) });

  const mediaSchema = mediaStructuredData(settings, media, seo);
  const related = pickRelatedMedia(recentMedia, media.id, media.category);
  const title = mediaTitle(media, seo);
  const absoluteDate = formatSiteDate(media.created_at);

  const ratio = mediaDisplayAspectRatio(
    media.width,
    media.height,
    1,
    MEDIA_ASPECT_LIMITS.detail,
  );

  return (
    <PageShell
      header={{
        variant: "sub",
        title,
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
              dateLabel: absoluteDate,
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
      {/* Desktop: media lengket di kiri, detail + komentar di kanan (pola pin
          galeri masonry) alih-alih satu kolom sempit yang memaksa gulir panjang. */}
      <div className="mx-auto max-w-lg lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <SharedMorph name={`pin-${media.id}`}>
          <MediaCarousel
            slides={slides}
            label={title}
            aspectRatio={ratio}
            sizes="(max-width: 672px) 100vw, (max-width: 1023px) 512px, 560px"
            preloadFirst
            allowFullscreen
            videoMuted={Boolean(pinMusic)}
            className="rounded-ios-lg lg:sticky-below-island lg:max-h-[calc(100dvh-8rem)]"
          />
        </SharedMorph>

        <div className="min-w-0">
          <div className="mt-4 flex items-center justify-between gap-3 lg:mt-0">
            <div className="flex items-center gap-2.5">
              <Avatar name={media.uploader_name || "Anonim"} size={40} />
              <div>
                <p className="text-sm font-semibold">
                  {media.uploader_name || "Anonim"}
                </p>
                <p className="text-muted flex flex-wrap items-center gap-x-1.5 text-xs">
                  <RelativeTime iso={media.created_at} />
                  <span aria-hidden="true">·</span>
                  <span>{absoluteDate}</span>
                </p>
              </div>
            </div>
            {media.category && (
              <MotionLink
                href={buildQueryHref("/galeri", { category: media.category })}
                prefetch={false}
              >
                <Chip variant="softPrimary" className="motion-pressable">
                  {media.category}
                </Chip>
              </MotionLink>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {pinMusic && (
              <PinMusicButton
                track={pinMusic.track}
                startSeconds={pinMusic.startSeconds}
                autoplay
              />
            )}
            {album && (
              <MotionLink
                href={`/album/${album.slug}`}
                prefetch={false}
                className={buttonClass({
                  variant: "secondary",
                  size: "sm",
                  className: "max-w-full gap-1.5",
                })}
              >
                <span className="text-muted">Album</span>
                <span className="truncate">{album.title}</span>
              </MotionLink>
            )}
            {media.url && (
              <a
                href={media.url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass({
                  variant: "outline",
                  size: "sm",
                  className: "gap-1.5 text-xs",
                })}
              >
                <ExternalLink className="size-3.5" aria-hidden="true" />
                Media asli
              </a>
            )}
          </div>

          {/* Setiap pin punya h1: judul admin bila ada, selain itu judul
              turunan (urutan di album, atau jenis · kategori · pengunggah ·
              tanggal) khusus pembaca layar/mesin pencari. */}
          <h1
            className={
              media.title
                ? "font-display mt-4 text-title1 font-bold text-balance"
                : "sr-only"
            }
          >
            {title}
          </h1>
          {media.caption && (
            <p className="text-muted mt-2 text-subhead leading-relaxed">
              {media.caption}
            </p>
          )}

          <ReactionBar
            kind="media"
            targetId={media.id}
            initialCounts={reactions.counts}
            available={reactions.available}
            demo={reactions.demo}
            className="mt-4"
          />

          <MentionedMembers members={mentionedMembers} settings={settings} />

          {(prevPin || nextPin) && (
            <nav
              aria-label="Navigasi pin dalam album"
              className="mt-5 grid grid-cols-2 gap-2.5"
            >
              {prevPin ? (
                <MotionLink
                  href={`/pin/${prevPin.id}`}
                  className={cardClass(
                    "interactive",
                    "flex items-center gap-2 p-2.5 text-left",
                  )}
                >
                  <ChevronLeft
                    className="text-muted size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="text-muted block text-[0.68rem] font-semibold">
                      Sebelumnya
                    </span>
                    <span className="block truncate text-xs font-semibold">
                      {peerTitle(prevPin)}
                    </span>
                  </span>
                </MotionLink>
              ) : (
                <span />
              )}
              {nextPin ? (
                <MotionLink
                  href={`/pin/${nextPin.id}`}
                  className={cardClass(
                    "interactive",
                    "flex items-center justify-end gap-2 p-2.5 text-right",
                  )}
                >
                  <span className="min-w-0">
                    <span className="text-muted block text-[0.68rem] font-semibold">
                      Berikutnya
                    </span>
                    <span className="block truncate text-xs font-semibold">
                      {peerTitle(nextPin)}
                    </span>
                  </span>
                  <ChevronRight
                    className="text-muted size-4 shrink-0"
                    aria-hidden="true"
                  />
                </MotionLink>
              ) : (
                <span />
              )}
            </nav>
          )}

          <PinComments
            mediaId={media.id}
            allowComments={media.allow_comments}
            initialComments={comments}
            totalCount={commentTotal}
          />
        </div>
      </div>

      {related.length > 0 && (
        <section
          aria-label="Pin lainnya"
          className="cv-auto mx-auto mt-8 w-full max-w-5xl"
        >
          <h2 className="font-display mb-3 text-title2 font-bold">
            Pin Lainnya
          </h2>
          {/* Masonry (bukan grid baris) agar rasio asli tidak meninggalkan celah. */}
          <MediaGrid items={related} />
        </section>
      )}
    </PageShell>
  );
}
