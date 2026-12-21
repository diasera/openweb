import "server-only";
import { getMembers, getSettings } from "@/lib/data";
import { getMusicLibrary } from "@/lib/data/music";
import { optionalRead } from "@/lib/data/read";
import { toTaggableMember, type TaggableMember } from "@/lib/members/tags";
import type { PublicMusicTrack } from "@/lib/music/types";
import { getContentLabels } from "@/lib/site-config";

export type PinFormOptions = {
  /** Anggota untuk pemilih tag. */
  members: TaggableMember[];
  /** Sebutan anggota dari pengaturan situs, huruf kecil (mis. "anggota"). */
  memberNoun: string;
  /** Pustaka musik aktif untuk pemilih lagu Pin. */
  musicLibrary: PublicMusicTrack[];
};

/**
 * Data pelengkap form Buat Pin dan Edit postingan. Semua bagian opsional:
 * gagal baca tetap menampilkan form, hanya tanpa baris tag atau musik.
 */
export async function getPinFormOptions(): Promise<PinFormOptions> {
  const [settings, members, musicLibrary] = await Promise.all([
    getSettings(),
    optionalRead("pin-form-members", () => getMembers(), []),
    optionalRead("pin-form-music", () => getMusicLibrary(), []),
  ]);
  return {
    members: members.map(toTaggableMember),
    memberNoun: getContentLabels(settings).memberPlural.toLowerCase(),
    musicLibrary,
  };
}
