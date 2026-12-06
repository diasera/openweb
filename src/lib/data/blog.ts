import { cache } from "react";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type { BlogPostRow } from "@/lib/types/database";
import { SAVED_ITEM_LIMITS } from "@/lib/constants";
import { normalizeStringList } from "@/lib/site-config";
import { isUuid } from "@/lib/utils/id";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import { plainText, readingTime } from "@/lib/utils/reading-time";
import { DEMO_POSTS } from "./demo";
import { isLookupSlug, unwrap, unwrapCount } from "./read";

export type PublishedPostFilter = {
  /** Filter kategori artikel. */
  category?: string;
  /** Filter satu tag artikel. */
  tag?: string;
};

/** Kartu artikel di daftar blog & koleksi tersimpan (tanpa menarik HTML penuh). */
export type PublicPostCard = Pick<
  BlogPostRow,
  | "id"
  | "title"
  | "slug"
  | "excerpt"
  | "category"
  | "cover_image_url"
  | "published_at"
  | "updated_at"
  | "author_name"
> & {
  reading_minutes: number;
};

/** Baris ringkas khusus /sitemap.xml tanpa kolom isi artikel. */
export type SitemapPostEntry = Pick<
  BlogPostRow,
  "slug" | "updated_at" | "published_at" | "cover_image_url"
>;

const CATEGORY_FILTER_LIMIT = 24;

const PUBLIC_POST_COLUMNS =
  "id, title, slug, excerpt, category, tags, content_html, content_text, reading_minutes, cover_image_url, status, author_name, published_at, created_at, updated_at" as const;

const PUBLIC_POST_COLUMNS_LEGACY =
  "id, title, slug, excerpt, category, tags, content_html, cover_image_url, status, author_name, published_at, created_at, updated_at" as const;

const POST_CARD_COLUMNS =
  "id, title, slug, excerpt, category, cover_image_url, published_at, updated_at, author_name, reading_minutes" as const;

const POST_CARD_COLUMNS_LEGACY =
  "id, title, slug, excerpt, category, cover_image_url, published_at, updated_at, author_name, content_html" as const;

const SITEMAP_POST_COLUMNS =
  "slug, updated_at, published_at, cover_image_url" as const;

type PostCardRow = Omit<PublicPostCard, "reading_minutes"> & {
  reading_minutes?: number | null;
  content_html?: string;
};

function matchesPostFilter(
  post: BlogPostRow,
  filter?: PublishedPostFilter,
): boolean {
  if (
    filter?.category &&
    post.category?.toLocaleLowerCase() !== filter.category.toLocaleLowerCase()
  ) {
    return false;
  }
  if (
    filter?.tag &&
    !(post.tags ?? []).some(
      (tag) => tag.toLocaleLowerCase() === filter.tag!.toLocaleLowerCase(),
    )
  ) {
    return false;
  }
  return true;
}

function publicPostRow(
  row: Omit<
    BlogPostRow,
    "content_json" | "author_id" | "previous_slugs" | "content_text" | "reading_minutes"
  > & {
    content_text?: string | null;
    reading_minutes?: number | null;
  },
): BlogPostRow {
  return {
    ...row,
    content_text:
      row.content_text ?? plainText(row.content_html, Number.MAX_SAFE_INTEGER),
    reading_minutes: row.reading_minutes ?? readingTime(row.content_html),
    content_json: null,
    author_id: null,
    previous_slugs: [],
  };
}

function toPublicPostCard(source: PostCardRow): PublicPostCard {
  return {
    id: source.id,
    title: source.title,
    slug: source.slug,
    excerpt: source.excerpt,
    category: source.category,
    cover_image_url: source.cover_image_url,
    published_at: source.published_at,
    updated_at: source.updated_at,
    author_name: source.author_name,
    reading_minutes:
      typeof source.reading_minutes === "number" && source.reading_minutes >= 1
        ? source.reading_minutes
        : readingTime(source.content_html ?? ""),
  };
}

export async function getPublishedPostCount(
  filter?: PublishedPostFilter,
): Promise<number> {
  if (!isSupabaseConfigured()) {
    return DEMO_POSTS.filter((post) => matchesPostFilter(post, filter)).length;
  }
  let query = createPublicSupabase()
    .from("blog_posts")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");
  if (filter?.category) query = query.eq("category", filter.category);
  if (filter?.tag) query = query.contains("tags", [filter.tag]);
  return unwrapCount("post-count", await query);
}

export async function getPublishedPostCategories(): Promise<string[]> {
  if (!isSupabaseConfigured()) {
    return normalizeStringList(
      DEMO_POSTS.flatMap((row) => (row.category ? [row.category] : [])),
      CATEGORY_FILTER_LIMIT,
    );
  }
  const data = unwrap(
    "post-categories",
    await createPublicSupabase()
      .from("blog_posts")
      .select("category")
      .eq("status", "published")
      .not("category", "is", null)
      .order("published_at", { ascending: false })
      .limit(200),
  );
  return normalizeStringList(
    (data ?? []).flatMap((row) => (row.category ? [row.category] : [])),
    CATEGORY_FILTER_LIMIT,
  );
}

export async function getPublishedPosts(
  limit = 30,
  offset = 0,
  filter?: PublishedPostFilter,
): Promise<PublicPostCard[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_POSTS.filter((post) => matchesPostFilter(post, filter))
      .slice(offset, offset + limit)
      .map(toPublicPostCard);
  }
  const sb = createPublicSupabase();
  const buildQuery = (columns: string) => {
    let query = sb
      .from("blog_posts")
      .select(columns)
      .eq("status", "published");
    if (filter?.category) query = query.eq("category", filter.category);
    if (filter?.tag) query = query.contains("tags", [filter.tag]);
    return query
      .order("published_at", { ascending: false })
      .range(offset, offset + limit - 1);
  };

  const primary = await buildQuery(POST_CARD_COLUMNS);
  if (primary.error && isSchemaOutdatedError(primary.error)) {
    const legacy = unwrap(
      "published-posts",
      await buildQuery(POST_CARD_COLUMNS_LEGACY),
    );
    return ((legacy ?? []) as unknown as PostCardRow[]).map(toPublicPostCard);
  }
  const data = unwrap("published-posts", primary);
  return ((data ?? []) as unknown as PostCardRow[]).map(toPublicPostCard);
}

/** Daftar minimal artikel terbit untuk sitemap (tanpa menarik HTML/konten). */
export async function getPublishedPostsForSitemap(
  limit = 1000,
): Promise<SitemapPostEntry[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_POSTS.slice(0, limit).map((post) => ({
      slug: post.slug,
      updated_at: post.updated_at,
      published_at: post.published_at,
      cover_image_url: post.cover_image_url,
    }));
  }
  const data = unwrap(
    "sitemap-posts",
    await createPublicSupabase()
      .from("blog_posts")
      .select(SITEMAP_POST_COLUMNS)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(limit),
  );
  return data ?? [];
}

/** Artikel terbit berdasarkan daftar id, mengikuti urutan permintaan. */
export async function getPublishedPostsByIds(
  ids: readonly string[],
): Promise<PublicPostCard[]> {
  const unique = [...new Set(ids)].slice(0, SAVED_ITEM_LIMITS.idsPerRequest);
  if (unique.length === 0) return [];
  if (!isSupabaseConfigured()) {
    return unique
      .flatMap((id) => DEMO_POSTS.find((post) => post.id === id) ?? [])
      .map(toPublicPostCard);
  }
  const valid = unique.filter(isUuid);
  if (valid.length === 0) return [];
  const sb = createPublicSupabase();
  const primary = await sb
    .from("blog_posts")
    .select(POST_CARD_COLUMNS)
    .eq("status", "published")
    .in("id", valid);
  let rows: PostCardRow[];
  if (primary.error && isSchemaOutdatedError(primary.error)) {
    const legacy = unwrap(
      "posts-by-ids",
      await sb
        .from("blog_posts")
        .select(POST_CARD_COLUMNS_LEGACY)
        .eq("status", "published")
        .in("id", valid),
    );
    rows = (legacy ?? []) as unknown as PostCardRow[];
  } else {
    rows = (unwrap("posts-by-ids", primary) ?? []) as unknown as PostCardRow[];
  }
  const byId = new Map(rows.map((row) => [row.id, toPublicPostCard(row)]));
  return valid.flatMap((id) => byId.get(id) ?? []);
}

export const getPostBySlug = cache(async (slug: string): Promise<BlogPostRow | null> => {
  if (!isSupabaseConfigured()) {
    return DEMO_POSTS.find((p) => p.slug === slug) ?? null;
  }
  const sb = createPublicSupabase();
  const selectPost = async (column: "slug" | "previous_slugs", columns: string) => {
    const base = sb.from("blog_posts").select(columns).eq("status", "published");
    if (column === "slug") return base.eq("slug", slug).maybeSingle();
    return base
      .contains("previous_slugs", [slug])
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle();
  };

  const primary = await selectPost("slug", PUBLIC_POST_COLUMNS);
  if (primary.error && isSchemaOutdatedError(primary.error)) {
    const legacy = unwrap(
      "post-by-slug",
      await selectPost("slug", PUBLIC_POST_COLUMNS_LEGACY),
    );
    if (legacy) return publicPostRow(legacy as unknown as BlogPostRow);
    if (!isLookupSlug(slug)) return null;
    const renamedLegacy = unwrap(
      "post-by-previous-slug",
      await selectPost("previous_slugs", PUBLIC_POST_COLUMNS_LEGACY),
    );
    return renamedLegacy ? publicPostRow(renamedLegacy as unknown as BlogPostRow) : null;
  }

  const data = unwrap("post-by-slug", primary);
  if (data) return publicPostRow(data as unknown as BlogPostRow);

  // Slug lama setelah judul diganti: halaman mengalihkan ke slug baru.
  if (!isLookupSlug(slug)) return null;
  const renamed = unwrap(
    "post-by-previous-slug",
    await selectPost("previous_slugs", PUBLIC_POST_COLUMNS),
  );
  return renamed ? publicPostRow(renamed as unknown as BlogPostRow) : null;
});
