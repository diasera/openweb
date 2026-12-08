import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import {
  getContentReactions,
  getPostBySlug,
  getPublishedPosts,
  getSettings,
} from "@/lib/data";
import { PageShell } from "@/components/public/page-shell";
import { ArticleContent, ArticleCover } from "@/components/public/article-content";
import { ArticleToc, ReadingProgressBar } from "@/components/public/article-toc";
import { MentionedMembers } from "@/components/public/mentioned-members";
import { PostRow } from "@/components/public/post-row";
import { ReactionBar } from "@/components/public/reaction-bar";
import { ShareButton, SaveButton } from "@/components/public/share-save";
import { StoryShareButton } from "@/components/public/story-share-button";
import { getMentionedMembersForPost } from "@/lib/members/activity";
import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/chip";
import { categoryColor } from "@/lib/categories";
import { readingTime } from "@/lib/utils/reading-time";
import { formatSiteDate } from "@/lib/utils/time";
import { normalizeArticleHtml } from "@/lib/blog/content";
import { prepareArticleToc } from "@/lib/blog/toc";
import { JsonLd } from "@/components/seo/json-ld";
import { BLOG_OG_CARD_PATH, buildPageMetadata, plainText } from "@/lib/seo";
import {
  articleStructuredData,
  breadcrumbStructuredData,
} from "@/lib/seo/structured-data";
import { getPhotoDestinationFrame } from "@/lib/media-editor/profiles";
import { MotionLink, listReveal } from "@/components/motion";
import { buildQueryHref } from "@/lib/utils/url";

const BLOG_COVER_FRAME = getPhotoDestinationFrame("blog-cover");

/** Artikel terkait: utamakan kategori sama, sisa diisi terbaru (maks 3). */
function pickRelatedPosts(
  posts: Awaited<ReturnType<typeof getPublishedPosts>>,
  currentSlug: string,
  category: string | null,
) {
  const others = posts.filter((post) => post.slug !== currentSlug);
  const sameCategory = others.filter((post) => post.category === category);
  const fallback = others.filter((post) => post.category !== category);
  return [...sameCategory, ...fallback].slice(0, 3);
}

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [post, settings] = await Promise.all([
    getPostBySlug(slug),
    getSettings(),
  ]);
  if (!post) {
    return buildPageMetadata(settings, {
      title: "Artikel tidak ditemukan",
      description: "Artikel yang diminta tidak tersedia.",
      path: `/blog/${slug}`,
      noIndex: true,
    });
  }
  const description =
    post.excerpt || plainText(post.content_html, 170) || post.title;
  return buildPageMetadata(settings, {
    title: post.title,
    description,
    path: `/blog/${post.slug}`,
    // Tanpa cover, kartu sosial artikel dirender otomatis oleh /api/og.
    image: post.cover_image_url ?? `${BLOG_OG_CARD_PATH}/${post.slug}`,
    type: "article",
    publishedTime: post.published_at,
    modifiedTime: post.updated_at,
    authors: [post.author_name || "Redaksi"],
  });
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const settingsPromise = getSettings();
  const recentPostsPromise = getPublishedPosts(12);
  const post = await getPostBySlug(slug);
  if (!post) notFound();
  // Slug lama (judul pernah diganti) dialihkan permanen ke URL kanonis.
  if (post.slug !== slug) permanentRedirect(`/blog/${post.slug}`);
  const [settings, recentPosts, mentionedMembers, reactions] = await Promise.all([
    settingsPromise,
    recentPostsPromise,
    getMentionedMembersForPost(post),
    getContentReactions("blog", post.id),
  ]);
  const related = pickRelatedPosts(recentPosts, post.slug, post.category);
  const { html: preparedHtml, headings } = prepareArticleToc(
    normalizeArticleHtml(post.content_html),
  );

  // Zona situs, bukan zona server: artikel 00.30 WIB tidak tampil sebagai kemarin.
  const dateStr = post.published_at
    ? formatSiteDate(post.published_at).toUpperCase()
    : "";

  return (
    <PageShell
      header={{
        variant: "sub",
        title: "",
        backHref: "/blog",
        right: (
          <>
            <StoryShareButton
              variant="icon"
              spec={{
                kind: "blog",
                siteName: settings.site_name,
                title: post.title,
                excerpt: post.excerpt,
                category: post.category,
                author: post.author_name,
                readingMinutes: post.reading_minutes ?? readingTime(post.content_html),
                coverUrl: post.cover_image_url,
                filename: `artikel-${post.slug.slice(0, 32)}`,
              }}
            />
            <ShareButton title={post.title} />
            <SaveButton kind="post" itemId={post.id} />
          </>
        ),
      }}
    >
      <JsonLd
        data={[
          articleStructuredData(settings, post),
          breadcrumbStructuredData(settings, [
            { name: "Beranda", path: "/" },
            { name: "Blog", path: "/blog" },
            { name: post.title, path: `/blog/${post.slug}` },
          ]),
        ]}
      />
      <ReadingProgressBar />
      <article className="mx-auto min-w-0 w-full max-w-2xl">
        {post.cover_image_url && (
          <ArticleCover
            slug={post.slug}
            title={post.title}
            src={post.cover_image_url}
            aspectRatio={BLOG_COVER_FRAME.aspectRatio}
            objectFit={BLOG_COVER_FRAME.objectFit}
          />
        )}

        {(post.category || dateStr) && (
          <p
            className="text-xs font-bold uppercase tracking-wide"
            style={{ color: categoryColor(post.category) }}
          >
            {post.category ? (
              <MotionLink
                href={buildQueryHref("/blog", { category: post.category })}
                prefetch={false}
                className="hover:underline"
              >
                {post.category}
              </MotionLink>
            ) : null}
            {post.category && dateStr ? " · " : null}
            {dateStr}
          </p>
        )}

        <h1 className="font-display mt-1.5 text-3xl font-bold leading-tight">
          {post.title}
        </h1>

        <div className="mt-4 flex items-center gap-3">
          <Avatar name={post.author_name || "Redaksi"} size={40} />
          <div>
            <p className="text-sm font-semibold">{post.author_name || "Redaksi"}</p>
            <p className="text-muted text-xs">{readingTime(post.content_html)} menit baca</p>
          </div>
        </div>

        <ArticleToc headings={headings} />

        <ArticleContent
          html={preparedHtml}
          title={post.title}
        />

        {post.tags && post.tags.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {post.tags.map((t) => (
              <MotionLink
                key={t}
                href={buildQueryHref("/blog", { tag: t })}
                prefetch={false}
              >
                <Chip
                  variant="soft"
                  className="motion-pressable transition-colors hover:text-foreground"
                >
                  #{t}
                </Chip>
              </MotionLink>
            ))}
          </div>
        )}

        <ReactionBar
          kind="blog"
          targetId={post.id}
          initialCounts={reactions.counts}
          available={reactions.available}
          demo={reactions.demo}
          className="border-border/70 mt-6 border-t pt-5"
        />

        <MentionedMembers members={mentionedMembers} settings={settings} className="mt-6" />
      </article>

      {related.length > 0 && (
        <section aria-label="Artikel terkait" className="cv-auto mx-auto mt-8 w-full max-w-2xl">
          <h2 className="font-display mb-3 text-lg font-bold">Artikel Terkait</h2>
          <div className="space-y-3">
            {related.map((p, index) => (
              <div key={p.id} {...listReveal(index)}>
                <PostRow post={p} />
              </div>
            ))}
          </div>
        </section>
      )}
    </PageShell>
  );
}
