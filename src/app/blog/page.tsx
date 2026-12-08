import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Newspaper, X } from "lucide-react";
import {
  getPublishedPostCategories,
  getPublishedPostCount,
  getPublishedPosts,
  getSettings,
} from "@/lib/data";
import { PageShell } from "@/components/public/page-shell";
import { FilterChips } from "@/components/public/filter-chips";
import { PostRow } from "@/components/public/post-row";
import { Pagination } from "@/components/public/pagination";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RelativeTime } from "@/components/ui/relative-time";
import { MotionLink, SharedMorph, listReveal } from "@/components/motion";
import { JsonLd } from "@/components/seo/json-ld";
import { buildPageMetadata, PUBLIC_PAGE_SEO } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/seo/structured-data";
import {
  buildQueryHref,
  normalizeQueryFilter,
  parsePageParam,
} from "@/lib/utils/url";
import { getPhotoDestinationFrame } from "@/lib/media-editor/profiles";

const BLOG_COVER_FRAME = getPhotoDestinationFrame("blog-cover");
const PAGE_SIZE = 10;

export const revalidate = 60;
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  // Autodiscovery feed: pembaca RSS menemukan /feed.xml otomatis. Dulu
  // `alternates` ditimpa di sini sehingga canonical /blog ikut hilang.
  return buildPageMetadata(settings, {
    ...PUBLIC_PAGE_SEO.blog,
    rssFeed: { url: "/feed.xml", title: `Blog ${settings.site_name}` },
  });
}

export default async function BlogListPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; category?: string; tag?: string }>;
}) {
  const settingsPromise = getSettings();
  const categoriesPromise = getPublishedPostCategories();
  const { page: pageParam, category: categoryParam, tag: tagParam } =
    await searchParams;
  const page = parsePageParam(pageParam);
  const category = normalizeQueryFilter(categoryParam);
  const tag = normalizeQueryFilter(tagParam);
  const filter = { category, tag };

  const [settings, categories, posts, total] = await Promise.all([
    settingsPromise,
    categoriesPromise,
    getPublishedPosts(PAGE_SIZE, (page - 1) * PAGE_SIZE, filter),
    getPublishedPostCount(filter),
  ]);
  const totalPages = Math.ceil(total / PAGE_SIZE);
  if (page > totalPages && totalPages > 0) notFound();

  const isFiltered = Boolean(category || tag);
  const featured = page === 1 && !isFiltered ? posts[0] : undefined;
  const rest = featured ? posts.slice(1) : posts;

  return (
    <PageShell>
      <JsonLd
        data={breadcrumbStructuredData(settings, [
          { name: "Beranda", path: "/" },
          { name: "Blog", path: "/blog" },
        ])}
      />
      <PageHeader
        size="large"
        title="Blog"
        description={`Cerita dan kabar terbaru dari ${settings.site_name}`}
      />

      <div className="mb-4 space-y-2">
        <FilterChips
          basePath="/blog"
          paramName="category"
          options={categories}
          activeValue={category}
          preserveQuery={{ tag }}
        />
        {tag && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Tag aktif:</span>
            <MotionLink
              href={buildQueryHref("/blog", { category })}
              prefetch={false}
              aria-label={`Hapus filter tag ${tag}`}
            >
              <Chip variant="softPrimary" className="motion-pressable">
                #{tag}
                <X className="size-3" aria-hidden="true" />
              </Chip>
            </MotionLink>
          </div>
        )}
      </div>

      {posts.length === 0 ? (
        <EmptyState
          illustration={isFiltered ? "search" : "articles"}
          icon={<Newspaper className="h-8 w-8" />}
          title={isFiltered ? "Tidak ada artikel yang cocok" : "Belum ada artikel"}
          description={
            isFiltered
              ? "Coba pilih kategori lain atau reset filter tag."
              : "Artikel yang diterbitkan admin akan tampil di sini."
          }
        />
      ) : (
        <div className="space-y-4">
          {featured && (
            <MotionLink
              href={`/blog/${featured.slug}`}
              className="animate-rise block"
            >
              <SharedMorph
                name={`post-cover-${featured.slug}`}
                enabled={Boolean(featured.cover_image_url)}
              >
                <div
                  className="motion-card rounded-ios-lg bg-surface-2 relative block overflow-hidden ring-1 ring-inset ring-black/8 dark:ring-white/12"
                  style={{ aspectRatio: BLOG_COVER_FRAME.aspectRatio }}
                >
                  {featured.cover_image_url ? (
                    <Image
                      src={featured.cover_image_url}
                      alt={featured.title}
                      fill
                      preload
                      fetchPriority="high"
                      sizes="(max-width: 767px) calc(100vw - 2rem), 1104px"
                      className="motion-parallax"
                      style={{ objectFit: BLOG_COVER_FRAME.objectFit }}
                    />
                  ) : (
                    <div className="liquid-gradient grain absolute inset-0" />
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-black/78 via-black/22 to-transparent" />
                  {featured.category && (
                    <div className="absolute left-4 top-4">
                      <Chip variant="media">{featured.category}</Chip>
                    </div>
                  )}
                  <div className="absolute inset-x-4 bottom-4 text-white sm:inset-x-6 sm:bottom-6">
                    <h2 className="font-display max-w-2xl text-title2 font-bold leading-snug tracking-tight sm:text-title1">
                      {featured.title}
                    </h2>
                    {featured.excerpt && (
                      <p className="mt-1.5 hidden max-w-xl line-clamp-2 text-footnote leading-relaxed text-white/84 sm:block">
                        {featured.excerpt}
                      </p>
                    )}
                    <p className="mt-1.5 text-xs font-medium tabular-nums text-white/82">
                      {featured.author_name || "Redaksi"}
                      {featured.published_at && (
                        <>
                          {" · "}
                          <RelativeTime iso={featured.published_at} />
                        </>
                      )}{" "}
                      · {featured.reading_minutes} mnt baca
                    </p>
                  </div>
                </div>
              </SharedMorph>
            </MotionLink>
          )}

          <div className="grid gap-3.5 md:grid-cols-2">
            {rest.map((p, index) => (
              <div key={p.id} {...listReveal(index + 1)}>
                <PostRow post={p} layout={rest.length >= 2 ? "feature" : "row"} />
              </div>
            ))}
          </div>
        </div>
      )}

      <Pagination
        basePath="/blog"
        current={page}
        total={totalPages}
        query={{ category, tag }}
      />
    </PageShell>
  );
}
