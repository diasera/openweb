import "server-only";
import { getMembers, getSettings } from "@/lib/data";
import { optionalRead } from "@/lib/data/read";
import { getContentLabels } from "@/lib/site-config";
import { toTaggableMember, type TaggableMember } from "./tags";

export type MemberTagOptions = {
  members: TaggableMember[];
  /** Sebutan anggota dari pengaturan situs, huruf kecil (mis. "anggota"). */
  noun: string;
};

/**
 * Data pemilih tag untuk Buat Pin dan Edit postingan. Daftar anggota hanya
 * pelengkap: gagal baca tetap menampilkan form, tanpa baris tag.
 */
export async function getMemberTagOptions(): Promise<MemberTagOptions> {
  const [settings, members] = await Promise.all([
    getSettings(),
    optionalRead("member-tag-options", () => getMembers(), []),
  ]);
  return {
    members: members.map(toTaggableMember),
    noun: getContentLabels(settings).memberPlural.toLowerCase(),
  };
}
