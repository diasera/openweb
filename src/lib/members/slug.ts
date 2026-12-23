import type { MemberRow } from "@/lib/db/rows";
import { ADMIN_MANAGED_PATHS } from "@/lib/constants";
import { normalizeSlugSource } from "@/lib/utils/slug";

const SLUG_SEPARATOR = /[^a-z0-9]+/g;
const EDGE_SEPARATOR = /^-+|-+$/g;

/** Slug milik route admin dan login, tidak boleh dipakai profil publik. */
export const RESERVED_MEMBER_SLUGS: ReadonlySet<string> = new Set(
  ADMIN_MANAGED_PATHS.flatMap((path) => {
    const segment = path.split("/").filter(Boolean).at(-1);
    return segment ? [segment] : [];
  }),
);

/**
 * Bentuk URL publik anggota dari namanya. Fungsi ini sengaja murni agar
 * aturan slug yang sama dapat dipakai oleh action admin, sitemap, dan UI.
 */
export function slugifyMemberName(name: string): string {
  const slug = normalizeSlugSource(name)
    .replace(SLUG_SEPARATOR, "-")
    .replace(EDGE_SEPARATOR, "");

  return slug || "member";
}

export function memberProfilePath(
  member: Pick<MemberRow, "slug">,
): `/profil/${string}` {
  return `/profil/${member.slug}`;
}
