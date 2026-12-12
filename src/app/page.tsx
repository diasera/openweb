import type { Metadata } from "next";
import { ArrowUpRight, Sparkles } from "lucide-react";
import {
  getAlbumForEvent,
  getApprovedMedia,
  getMemberCount,
  getMembers,
  getMemoriesToday,
  getNextEvent,
  getPublicMessages,
  getPublishedPosts,
  getSettings,
} from "@/lib/data";
import { optionalRead } from "@/lib/data/read";
import { PageShell } from "@/components/public/page-shell";
import { Hero } from "@/components/public/hero";
import { SectionHeader } from "@/components/ui/section-header";
import { MemberRail } from "@/components/public/member-rail";
import { HighlightGrid } from "@/components/public/highlight-grid";
import { MessageBoard } from "@/components/public/message-board";
import { MemoriesRail } from "@/components/public/memories-rail";
import { EventCard } from "@/components/public/event-card";
import { PostRow } from "@/components/public/post-row";
import { SiteColophon } from "@/components/public/site-colophon";
import { Chip } from "@/components/ui/chip";
import { MotionLink, listReveal } from "@/components/motion";
import { JsonLd } from "@/components/seo/json-ld";
import {
  buildPageMetadata,
  getHomeSeoDescription,
  getHomeSeoTitle,
  getSiteUrl,
} from "@/lib/seo";
import { homeStructuredData } from "@/lib/seo/structured-data";
import {
  getContentLabels,
  resolveHeroContent,
  toDisplayLabel,
} from "@/lib/site-config";
import { cn } from "@/lib/utils/cn";

// Segarkan konten berkala setelah media atau pesan dikelola admin.
export const revalidate = 120;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  const title = getHomeSeoTitle(settings);
  const description = getHomeSeoDescription(settings);
  return buildPageMetadata(settings, {
    title,
    description,
    path: "/",
    absoluteTitle: true,
  });
}

const HOME_MEMBER_PREVIEW_LIMIT = 16;

export default async function Home() {
  const nextEventPromise = getNextEvent();
  const [
    settings,
    members,
    totalMembers,
    media,
    messages,
    memories,
    nextEvent,
    nextEventAlbum,
    latestPosts,
  ] = await Promise.all([
    getSettings(),
    getMembers(HOME_MEMBER_PREVIEW_LIMIT),
    getMemberCount(),
    getApprovedMedia({ limit: 12, pinnedOnly: true }),
    getPublicMessages({ limit: 8, pinnedOnly: true }),
    getMemoriesToday(),
    nextEventPromise,
    nextEventPromise.then((event) =>
      event
        ? optionalRead("home-next-event-album", () => getAlbumForEvent(event.id), null)
        : null,
    ),
    optionalRead("home-posts", () => getPublishedPosts(3), []),
  ]);
  const labels = getContentLabels(settings);
  const memberLabel = toDisplayLabel(labels.memberPlural, settings.locale);
  const hasEventAndPosts = Boolean(nextEvent && latestPosts.length > 0);

  return (
    <PageShell>
      <JsonLd data={homeStructuredData(settings)} />
      <div className="space-y-7 sm:space-y-10">
        <Hero
          {...resolveHeroContent(settings)}
          imageUrl={settings.hero_image_url}
          imageWidth={settings.hero_image_width}
          imageHeight={settings.hero_image_height}
        />

        {members.length > 0 && (
          <section data-nosnippet aria-labelledby="home-members" className="motion-reveal">
            <SectionHeader
              id="home-members"
              title={memberLabel}
              count={totalMembers}
              actionHref="/anggota"
            />
            <MemberRail members={members} />
          </section>
        )}

        {/* Bento Editorial: pasangkan Acara Berikutnya + Artikel Terbaru berdampingan di Desktop */}
        {(nextEvent || latestPosts.length > 0) && (
          <div
            className={cn(
              "grid gap-6",
              hasEventAndPosts && "lg:grid-cols-12 lg:items-start lg:gap-5",
            )}
          >
            {nextEvent && (
              <section
                aria-labelledby="home-event"
                className={cn(
                  "motion-reveal flex flex-col",
                  hasEventAndPosts && "lg:col-span-7",
                )}
              >
                <SectionHeader
                  id="home-event"
                  title="Acara berikutnya"
                  actionHref="/agenda"
                  actionLabel="Semua agenda"
                />
                <EventCard
                  event={nextEvent}
                  siteUrl={getSiteUrl(settings)}
                  featured
                  album={
                    nextEventAlbum
                      ? { slug: nextEventAlbum.slug, title: nextEventAlbum.title }
                      : null
                  }
                />
              </section>
            )}

            {latestPosts.length > 0 && (
              <section
                aria-labelledby="home-posts"
                className={cn(
                  "motion-reveal flex flex-col",
                  hasEventAndPosts && "lg:col-span-5",
                )}
              >
                <SectionHeader
                  id="home-posts"
                  title="Artikel terbaru"
                  actionHref="/blog"
                  actionLabel="Semua artikel"
                />
                {latestPosts.length === 1 ? (
                  <div className="flex-1">
                    <PostRow
                      post={latestPosts[0]!}
                      layout={hasEventAndPosts ? "feature" : "row"}
                    />
                  </div>
                ) : (
                  <div
                    className={cn(
                      "grid flex-1 gap-3",
                      !hasEventAndPosts &&
                        (latestPosts.length === 2
                          ? "md:grid-cols-2"
                          : "md:grid-cols-3"),
                    )}
                  >
                    {latestPosts.map((post, index) => (
                      <div key={post.id} {...listReveal(index)}>
                        <PostRow
                          post={post}
                          layout={!hasEventAndPosts ? "feature" : "row"}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {memories.length > 0 && (
          <section data-nosnippet aria-labelledby="home-memories" className="motion-reveal">
            <SectionHeader
              id="home-memories"
              title="Kenangan hari ini"
              subtitle="Momen pada tanggal yang sama di tahun-tahun sebelumnya"
            />
            <MemoriesRail media={memories} />
          </section>
        )}

        <section data-nosnippet aria-labelledby="home-highlights">
          <SectionHeader
            id="home-highlights"
            title="Sorotan galeri"
            count={media.length}
            actionHref="/galeri"
            actionLabel="Buka galeri"
          />
          <HighlightGrid media={media} />
        </section>

        {/* Showcase Kilas Balik 3D kontras gelap-mesh agar memecah ritme kartu terang */}
        <section aria-label="Kilas Balik" className="motion-reveal">
          <MotionLink
            href="/kilas-balik"
            data-spotlight
            data-depth-tilt
            className="spatial-3d spatial-3d-slab group relative block rounded-3xl border border-white/18 shadow-elevated"
          >
            <span
              aria-hidden="true"
              className="spatial-layer-back pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
            >
              <span className="liquid-gradient absolute inset-0" />
              <span className="absolute inset-0 bg-linear-to-r from-black/72 via-black/52 to-black/38 transition-opacity duration-500 group-hover:opacity-90" />
            </span>
            <div
              className="relative flex flex-col gap-5 p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8"
              style={{ transformStyle: "preserve-3d" }}
            >
              <div className="spatial-layer-mid min-w-0 max-w-2xl">
                <Chip variant="media" className="text-caption2 font-semibold tracking-wide">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  <span>Kilas Balik &amp; Mode Story</span>
                </Chip>
                <h2 className="font-display mt-3 text-title2 font-bold leading-snug tracking-tight text-balance sm:text-title1">
                  Rangkuman perjalanan {settings.site_name}
                </h2>
                <p className="motion-text-reveal mt-1.5 max-w-xl text-footnote leading-relaxed text-white/84 sm:text-subhead">
                  Statistik karya, bulan teramai, sorotan {labels.memberPlural}, hingga Songfess favorit dalam tampilan Story interaktif.
                </p>
              </div>
              <span className="spatial-layer-front motion-pressable inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full border border-white/75 bg-white/82 px-5 text-sm font-bold text-[#0b0d14] shadow-[0_0_0_0.5px_rgb(0_0_0/0.28),0_10px_24px_-6px_rgb(0_0_0/0.42),inset_0_1.5px_0_#fff] transition-transform duration-[var(--motion-control)] group-hover:scale-[1.03] group-hover:bg-white/92 sm:self-center">
                <span>Buka Kilas Balik</span>
                <ArrowUpRight
                  className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>
          </MotionLink>
        </section>

        <div className="cv-auto">
          <MessageBoard
            messages={messages}
            actionHref="/pesan"
            emptyDescription="Belum ada pesan anonim yang dipin. Jadilah yang pertama mengirim."
            composerSuccessNote="Terkirim! Pesan akan tampil di papan setelah disetujui admin."
          />
        </div>

        <SiteColophon
          siteName={settings.site_name}
          footerText={settings.footer_text}
          className="pt-2"
        />
      </div>
    </PageShell>
  );
}
