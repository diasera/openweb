import { eventPagePath } from "@/lib/agenda/calendar";
import type { SearchHit } from "./shapes";
import { read } from "./source";

/** Hasil pencarian cepat, siap ditautkan. */
export type SiteSearchResult = Omit<SearchHit, "slug"> & { href: string };

const LIMIT_PER_KIND = 5;
const KIND_ORDER: readonly SearchHit["kind"][] = ["member", "media", "blog", "album", "event"];

function searchHref({ kind, id, slug }: SearchHit): string {
  if (kind === "member") return `/profil/${slug}`;
  if (kind === "blog") return `/blog/${slug}`;
  if (kind === "album") return `/album/${slug}`;
  return kind === "event" ? eventPagePath(id) : `/pin/${id}`;
}

/** Pencarian satu kotak lintas anggota, Pin, artikel, album, dan agenda. */
export async function searchSiteContent(query: string): Promise<SiteSearchResult[]> {
  const words = query.trim();
  if (words.length < 2) return [];
  const hits = await read("searchSite")(words, LIMIT_PER_KIND);
  return hits
    .filter((hit) => hit.kind === "media" || hit.kind === "event" || hit.slug)
    .toSorted((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
    .map((hit) => ({
      kind: hit.kind,
      id: hit.id,
      title: hit.title,
      subtitle: hit.subtitle,
      href: searchHref(hit),
    }));
}
