import { cache } from "react";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type { MemberRow } from "@/lib/types/database";
import { ensureMemberSlugs } from "@/lib/members/slug";
import { isUuid } from "@/lib/utils/id";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import { DEMO_MEMBERS } from "./demo";
import { isLookupSlug, unwrap, unwrapCount } from "./read";

export async function getMembers(limit?: number): Promise<MemberRow[]> {
  if (!isSupabaseConfigured()) {
    return ensureMemberSlugs(DEMO_MEMBERS).slice(
      0,
      limit ?? DEMO_MEMBERS.length,
    );
  }
  let q = createPublicSupabase()
    .from("members")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (limit) q = q.limit(limit);
  return ensureMemberSlugs(unwrap("members", await q) ?? []);
}

/**
 * Resolve URL profil canonical berbasis slug. UUID lama masih dikenali agar
 * halaman dapat mengarahkannya ke URL baru tanpa memutus tautan tersimpan.
 */
export const getMemberByProfileKey = cache(async (key: string): Promise<MemberRow | null> => {
  if (!isSupabaseConfigured()) {
    return DEMO_MEMBERS.find((member) => member.slug === key || member.id === key) ?? null;
  }
  const sb = createPublicSupabase();
  const bySlug = await sb.from("members").select("*").eq("slug", key).maybeSingle();
  if (bySlug.error && isSchemaOutdatedError(bySlug.error)) {
    const members = await getMembers();
    return (
      members.find(
        (member) => member.slug === key || (isUuid(key) && member.id === key),
      ) ?? null
    );
  }
  const member = unwrap("member-by-slug", bySlug);
  if (member) return member;

  if (isUuid(key)) {
    const byId = unwrap(
      "member-by-id",
      await sb.from("members").select("*").eq("id", key).maybeSingle(),
    );
    if (byId) return ensureMemberSlugs([byId])[0] ?? null;
  }

  // Slug lama setelah nama anggota diganti: halaman mengalihkan ke slug baru.
  if (!isLookupSlug(key)) return null;
  const renamed = unwrap(
    "member-by-previous-slug",
    await sb
      .from("members")
      .select("*")
      .contains("previous_slugs", [key])
      .limit(1)
      .maybeSingle(),
  );
  return renamed;
});

export async function getMemberCount(): Promise<number> {
  if (!isSupabaseConfigured()) return DEMO_MEMBERS.length;
  return unwrapCount(
    "member-count",
    await createPublicSupabase()
      .from("members")
      .select("id", { count: "exact", head: true }),
  );
}
