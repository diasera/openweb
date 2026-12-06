import "server-only";
import { isSlugVariantOf } from "@/lib/utils/slug";
import { checkedDatabaseCall, type CheckedMutation } from "./mutation";

type SlugPrefixLookup = (likePattern: string) => PromiseLike<{
  data: Array<{ id: string; slug: string }> | null;
  error: { code?: string; message?: string } | null;
}>;

const MAX_SUFFIX = 51;

function escapeLikePrefix(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Slug unik per tabel dalam SATU round-trip prefix query (alih-alih hingga 50
 * query berurutan): base, base-2, base-3, … lalu cap waktu sebagai cadangan.
 * `current` dipertahankan selama masih varian `base` dan tidak dipakai baris lain.
 */
export async function findAvailableSlug(
  scope: string,
  base: string,
  excludeId: string | null,
  lookupByPrefix: SlugPrefixLookup,
  current?: string | null,
): Promise<CheckedMutation<string>> {
  const result = await checkedDatabaseCall(
    `${scope}.slug`,
    "Gagal memeriksa URL.",
    lookupByPrefix(`${escapeLikePrefix(base)}%`),
  );
  if (!result.ok) return result;

  const taken = new Map<string, string>();
  for (const row of result.data ?? []) {
    if (row.id !== excludeId) taken.set(row.slug, row.id);
  }

  if (current && excludeId && isSlugVariantOf(current, base) && !taken.has(current)) {
    return { ok: true, data: current };
  }

  if (!taken.has(base)) {
    return { ok: true, data: base };
  }

  for (let suffix = 2; suffix <= MAX_SUFFIX; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) {
      return { ok: true, data: candidate };
    }
  }

  return { ok: true, data: `${base}-${Date.now()}` };
}
