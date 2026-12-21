import type { MemberRow } from "@/lib/types/database";
import { normalizeMentionText, textMentionsMember } from "./name-match";

/** Batas tag per Pin: cukup untuk foto satu kelas, tetap ringan dirender. */
export const MAX_MEMBER_TAGS = 20;

/** Data anggota secukupnya untuk pemilih tag di peramban (tanpa NIM/bio). */
export type TaggableMember = Pick<MemberRow, "id" | "name" | "photo_url" | "position" | "is_pengurus">;

export function toTaggableMember(member: TaggableMember): TaggableMember {
  return {
    id: member.id,
    name: member.name,
    photo_url: member.photo_url,
    position: member.position,
    is_pengurus: member.is_pengurus,
  };
}

/**
 * Bentuk kanonis daftar tag: urutan pilihan dipertahankan, duplikat dibuang,
 * ID yang bukan anggota situs (bila `knownIds` diberikan) diabaikan, lalu
 * dipotong pada batas tag.
 */
export function normalizeMemberTagIds(
  ids: readonly string[],
  knownIds?: ReadonlySet<string>,
): string[] {
  const unique = [...new Set(ids)].filter((id) => !knownIds || knownIds.has(id));
  return unique.slice(0, MAX_MEMBER_TAGS);
}

/**
 * Saran tag dari teks Pin (judul, caption): pencocok nama yang sama dengan
 * indeks artikel, tetapi hanya sebagai saran yang harus diketuk pengguna.
 */
export function suggestMemberTags<Member extends { id: string; name: string }>(
  members: readonly Member[],
  values: unknown[],
  taggedIds: ReadonlySet<string>,
): Member[] {
  return members.filter(
    (member) => !taggedIds.has(member.id) && textMentionsMember(member.name, values),
  );
}

/** Kolom cari pemilih tag: potongan nama atau jabatan, tanpa peduli kapital/diakritik. */
export function filterMembersByQuery<Member extends { name: string; position?: string | null }>(
  members: readonly Member[],
  query: string,
): Member[] {
  const needle = normalizeMentionText(query);
  if (!needle) return [...members];
  return members.filter((member) =>
    normalizeMentionText(`${member.name} ${member.position ?? ""}`).includes(needle),
  );
}
