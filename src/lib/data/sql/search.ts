import { type RawBuilder, sql } from "kysely";
import { readDb } from "@/lib/db";
import type { SearchHit } from "../shapes";

interface SearchTarget {
  kind: SearchHit["kind"];
  table: "members" | "media" | "blog_posts" | "albums" | "events";
  title: RawBuilder<string>;
  subtitle: RawBuilder<string | null>;
  slug: RawBuilder<string | null>;
  /** Harus sama persis dengan indeks pencariannya di database/migrations. */
  document: RawBuilder<unknown>;
  /** Kolom yang juga dicocokkan sebagai potongan teks. */
  fragments: RawBuilder<unknown>[];
  /** Syarat tayang, sama dengan indeks parsialnya. */
  visible: RawBuilder<unknown>;
  /** Urutan bila nilai kecocokannya sama. */
  order: RawBuilder<unknown>;
}

const text = (value: string) => sql<string>`${sql.raw(value)}`;
const weighted = (parts: Record<string, "A" | "B" | "C">) =>
  sql`(${sql.join(
    Object.entries(parts).map(
      ([value, weight]) =>
        sql`setweight(to_tsvector('public.app_search', ${sql.raw(value)}), ${sql.lit(weight)})`,
    ),
    sql` || `,
  )})`;

const TARGETS: readonly SearchTarget[] = [
  {
    kind: "member",
    table: "members",
    title: text("name"),
    subtitle: text("position"),
    slug: text("slug"),
    document: sql`to_tsvector('public.app_search', name || ' ' || coalesce(position, '') || ' ' || coalesce(nim, ''))`,
    fragments: [text("name"), text("nim")],
    visible: sql`true`,
    order: sql`name`,
  },
  {
    kind: "media",
    table: "media",
    title: sql`coalesce(nullif(title, ''), 'Media')`,
    subtitle: text("category"),
    slug: sql`null::text`,
    document: sql`to_tsvector(
      'public.app_search',
      coalesce(title, '') || ' ' || coalesce(caption, '') || ' ' ||
      coalesce(category, '') || ' ' || coalesce(uploader_name, '')
    )`,
    fragments: [text("title"), text("caption")],
    visible: sql`status = 'approved'`,
    order: sql`created_at desc`,
  },
  {
    kind: "blog",
    table: "blog_posts",
    title: text("title"),
    subtitle: text("category"),
    slug: text("slug"),
    document: weighted({ title: "A", "coalesce(excerpt, '')": "B", content_text: "C" }),
    fragments: [text("title"), text("excerpt")],
    visible: sql`status = 'published'`,
    order: sql`published_at desc nulls last`,
  },
  {
    kind: "album",
    table: "albums",
    title: text("title"),
    subtitle: text("description"),
    slug: text("slug"),
    document: weighted({ title: "A", "coalesce(description, '')": "B" }),
    fragments: [text("title"), text("description")],
    visible: sql`true`,
    order: sql`created_at desc`,
  },
  {
    kind: "event",
    table: "events",
    title: text("title"),
    subtitle: text("location"),
    slug: sql`null::text`,
    document: weighted({
      title: "A",
      "coalesce(location, '')": "B",
      "coalesce(description, '')": "C",
    }),
    fragments: [text("title"), text("location"), text("description")],
    visible: sql`is_published = true`,
    order: sql`starts_at desc`,
  },
];

/** Tiap kata menjadi awalan: "kema foto" menemukan "kemah" beserta "foto". */
function prefixQuery(words: string): string | null {
  const terms = words.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  return terms ? terms.map((term) => `${term}:*`).join(" & ") : null;
}

/**
 * Pencarian lintas isi situs. Kecocokan kata (bahasa Indonesia, dengan nilai)
 * selalu di atas; sisanya diisi yang hanya mengandung potongan teksnya.
 */
export async function searchSite(words: string, limit: number): Promise<SearchHit[]> {
  const terms = sql`to_tsquery('public.app_search', ${prefixQuery(words)})`;
  const pattern = `%${words.replace(/[\\%_]/g, "\\$&")}%`;
  const searches = TARGETS.map((target) => {
    const found = sql`${target.document} @@ ${terms}`;
    const contains = sql.join(
      target.fragments.map((column) => sql`${column} ilike ${pattern}`),
      sql` or `,
    );
    return sql`(
      select ${sql.lit(target.kind)} as kind, id, ${target.title} as title,
        ${target.subtitle} as subtitle, ${target.slug} as slug
      from ${sql.table(target.table)}
      where ${target.visible} and (${found} or ${contains})
      order by case when ${found} then ts_rank(${target.document}, ${terms}) else 0 end desc,
        ${target.order}
      limit ${limit}
    )`;
  });
  const { rows } = await sql<SearchHit>`${sql.join(searches, sql` union all `)}`.execute(readDb());
  return rows;
}
