import { normalizeSearchText } from "@/lib/utils/search-text";

const IGNORED_NAME_PARTS = new Set([
  "muh",
  "muhammad",
  "moh",
  "mohammad",
  "mohamad",
  "mhd",
  "anggota",
]);

function memberNameTerms(name: string) {
  const all = normalizeSearchText(name).split(" ").filter(Boolean);
  let parts = all.filter(
    (part) => part.length >= 3 && !IGNORED_NAME_PARTS.has(part),
  );
  if (parts.length === 0) parts = all.filter((part) => part.length >= 2);
  return [...new Set(parts)];
}

/** Cocokkan kata utuh agar “Nur” tidak salah cocok dengan “menurut”. */
export function textMentionsMember(name: string, values: unknown[]) {
  const terms = memberNameTerms(name);
  if (terms.length === 0) return false;
  const haystack = ` ${normalizeSearchText(
    values
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value): value is string => typeof value === "string")
      .join(" "),
  )} `;
  return terms.some((term) => haystack.includes(` ${term} `));
}
