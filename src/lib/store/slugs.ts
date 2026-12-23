import { sql } from "kysely";
import { firstFreeSlug, withPreviousSlug } from "@/lib/utils/slug";
import type { Change } from "./job";

/**
 * Slug yang belum dipakai untuk sebuah judul. Dua penyimpanan bersamaan
 * bergantian di sini sampai transaksinya selesai, jadi judul yang sama tidak
 * pernah berebut satu alamat.
 */
export async function claimSlug(
  change: Change,
  table: "albums" | "blog_posts" | "members",
  base: string,
  current: { id: string; slug: string } | null,
  reserved: Iterable<string> = [],
): Promise<string> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`slug:${table}`}, 0))`.execute(change);
  const others = await sql<{ slug: string }>`
    select slug from ${sql.table(table)}
    where (slug = ${base} or slug like ${`${base}-%`})
      and id is distinct from ${current?.id ?? null}::uuid
  `.execute(change);
  const taken = new Set([...reserved, ...others.rows.map((row) => row.slug)]);
  return firstFreeSlug(base, taken, current?.slug);
}

/** Alamat lama tetap dialihkan setelah judul atau namanya diganti. */
export const renamedFrom = (current: { slug: string; previous_slugs: string[] }, slug: string) =>
  current.slug === slug
    ? {}
    : { previous_slugs: withPreviousSlug(current.previous_slugs, current.slug, slug) };
