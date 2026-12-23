import { sql, type SqlBool } from "kysely";
import { readDb } from "@/lib/db";
import { countRows } from "@/lib/db/count";
import {
  POST_CARD_COLUMNS,
  type PostFilter,
  PUBLIC_POST_COLUMNS,
  type PublicPost,
  type PublicPostCard,
  SITEMAP_POST_COLUMNS,
  type SitemapPost,
} from "../shapes";

function publishedPosts({ category, tag }: PostFilter = {}) {
  let query = readDb().selectFrom("blog_posts").where("status", "=", "published");
  if (category) query = query.where("category", "=", category);
  if (tag) query = query.where(sql<SqlBool>`tags @> array[${tag}]::text[]`);
  return query;
}

export const getPublishedPostCount = (filter?: PostFilter) => countRows(publishedPosts(filter));

/** Kategori yang paling baru dipakai lebih dulu; dirapikan pemanggilnya. */
export async function getPublishedPostCategories(): Promise<string[]> {
  const rows = await publishedPosts()
    .select("category")
    .where("category", "is not", null)
    .groupBy("category")
    .orderBy((eb) => eb.fn.max("published_at"), "desc")
    .$narrowType<{ category: string }>()
    .execute();
  return rows.map((row) => row.category);
}

export function getPublishedPosts(
  limit: number,
  offset: number,
  filter?: PostFilter,
): Promise<PublicPostCard[]> {
  return publishedPosts(filter)
    .select(POST_CARD_COLUMNS)
    .orderBy("published_at", "desc")
    .orderBy("id")
    .limit(limit)
    .offset(offset)
    .execute();
}

export function getPublishedPostsForSitemap(limit: number): Promise<SitemapPost[]> {
  return publishedPosts()
    .select(SITEMAP_POST_COLUMNS)
    .orderBy("published_at", "desc")
    .orderBy("id")
    .limit(limit)
    .execute();
}

/** Slug kanonis lebih dulu, lalu slug lama; halaman mengalihkan ke alamat barunya. */
export async function getPostBySlug(slug: string): Promise<PublicPost | null> {
  const post = await publishedPosts()
    .select(PUBLIC_POST_COLUMNS)
    .where((eb) => eb.or([eb("slug", "=", slug), eb(eb.val(slug), "=", eb.fn.any("previous_slugs"))]))
    .orderBy((eb) => eb("slug", "=", slug), "desc")
    .orderBy("published_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return post ?? null;
}
