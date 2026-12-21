import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type { SiteSearchRow } from "@/lib/types/database";
import { eventPagePath } from "@/lib/agenda/calendar";
import { ensureMemberSlugs } from "@/lib/members/slug";
import {
  DEMO_ALBUMS,
  DEMO_EVENTS,
  DEMO_MEDIA,
  DEMO_MEMBERS,
  DEMO_POSTS,
} from "./demo";
import { unwrapFeature } from "./read";

/** Hasil pencarian situs (pencarian cepat Kapsul Atas) lintas anggota, media, blog, album, dan agenda. */
export type SiteSearchResult = {
  kind: "media" | "blog" | "member" | "album" | "event";
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
};

const SEARCH_LIMIT_PER_KIND = 5;

const SEARCH_KIND_ORDER: Record<SiteSearchResult["kind"], number> = {
  member: 0,
  media: 1,
  blog: 2,
  album: 3,
  event: 4,
};

function searchHref(row: SiteSearchRow): string {
  if (row.kind === "member") return `/profil/${row.slug}`;
  if (row.kind === "blog") return `/blog/${row.slug}`;
  if (row.kind === "album") return `/album/${row.slug}`;
  if (row.kind === "event") return eventPagePath(row.id);
  return `/pin/${row.id}`;
}

function demoSearch(needle: string): SiteSearchRow[] {
  const matches = (...values: Array<string | null | undefined>) =>
    values.some((value) => value?.toLowerCase().includes(needle));
  return [
    ...ensureMemberSlugs(DEMO_MEMBERS)
      .filter((m) => matches(m.name, m.position, m.nim))
      .slice(0, SEARCH_LIMIT_PER_KIND)
      .map((m) => ({
        kind: "member" as const,
        id: m.id,
        title: m.name,
        subtitle: m.position ?? null,
        slug: m.slug,
      })),
    ...DEMO_MEDIA.filter((m) => matches(m.title, m.caption, m.category, m.uploader_name))
      .slice(0, SEARCH_LIMIT_PER_KIND)
      .map((m) => ({
        kind: "media" as const,
        id: m.id,
        title: m.title || "Media",
        subtitle: m.category ?? null,
        slug: null,
      })),
    ...DEMO_POSTS.filter((p) => matches(p.title, p.excerpt, p.content_text))
      .slice(0, SEARCH_LIMIT_PER_KIND)
      .map((p) => ({
        kind: "blog" as const,
        id: p.id,
        title: p.title,
        subtitle: p.category ?? null,
        slug: p.slug,
      })),
    ...DEMO_ALBUMS.filter((a) => matches(a.title, a.description))
      .slice(0, SEARCH_LIMIT_PER_KIND)
      .map((a) => ({
        kind: "album" as const,
        id: a.id,
        title: a.title,
        subtitle: a.description ?? null,
        slug: a.slug,
      })),
    ...DEMO_EVENTS.filter((e) => e.is_published && matches(e.title, e.location, e.description))
      .slice(0, SEARCH_LIMIT_PER_KIND)
      .map((e) => ({
        kind: "event" as const,
        id: e.id,
        title: e.title,
        subtitle: e.location ?? null,
        slug: null,
      })),
  ];
}

/**
 * Pencarian publik satu kotak untuk pencarian cepat Kapsul Atas. Database memakai
 * full-text search bahasa Indonesia (stemming + awalan kata) dengan cadangan
 * substring; RLS memastikan hanya konten layak-publik yang bisa ditemukan.
 */
export async function searchSiteContent(
  query: string,
): Promise<SiteSearchResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const rows = !isSupabaseConfigured()
    ? demoSearch(clean.toLowerCase())
    : unwrapFeature(
        "search",
        await createPublicSupabase().rpc("search_site", {
          p_query: clean,
          p_limit: SEARCH_LIMIT_PER_KIND,
        }),
        [],
      );

  return rows
    .filter((row) => row.kind === "media" || row.kind === "event" || row.slug)
    .toSorted((a, b) => SEARCH_KIND_ORDER[a.kind] - SEARCH_KIND_ORDER[b.kind])
    .map((row) => ({
      kind: row.kind,
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      href: searchHref(row),
    }));
}
