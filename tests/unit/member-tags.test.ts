import { describe, expect, it } from "vitest";
import {
  MAX_MEMBER_TAGS,
  filterMembersByQuery,
  normalizeMemberTagIds,
  suggestMemberTags,
} from "@/lib/members/tags";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const members = [
  { id: id(1), name: "Dimas Pratama", position: "Ketua" },
  { id: id(2), name: "Nur Haeni", position: null },
  { id: id(3), name: "Hafizah", position: "Bendahara" },
];

describe("Daftar tag anggota pada Pin", () => {
  it("membuang duplikat dan mempertahankan urutan pilihan", () => {
    expect(normalizeMemberTagIds([id(3), id(1), id(3)])).toEqual([id(3), id(1)]);
  });

  it("membuang ID yang bukan anggota situs", () => {
    const known = new Set([id(1), id(2)]);
    expect(normalizeMemberTagIds([id(1), id(9), id(2)], known)).toEqual([id(1), id(2)]);
  });

  it(`membatasi tag hingga ${MAX_MEMBER_TAGS} anggota`, () => {
    const many = Array.from({ length: MAX_MEMBER_TAGS + 5 }, (_, n) => id(n + 1));
    expect(normalizeMemberTagIds(many)).toHaveLength(MAX_MEMBER_TAGS);
  });
});

describe("Saran tag dari teks Pin", () => {
  it("menyarankan anggota yang namanya disebut di judul atau caption", () => {
    const suggested = suggestMemberTags(
      members,
      ["Latihan presentasi", "Foto bareng Dimas dan Hafizah"],
      new Set(),
    );
    expect(suggested.map((member) => member.id)).toEqual([id(1), id(3)]);
  });

  it("tidak menyarankan anggota yang sudah ditandai", () => {
    const suggested = suggestMemberTags(members, ["Dimas dan Hafizah"], new Set([id(1)]));
    expect(suggested.map((member) => member.id)).toEqual([id(3)]);
  });

  it("mencocokkan kata utuh, bukan potongan kata", () => {
    expect(suggestMemberTags(members, ["menurut dosen"], new Set())).toEqual([]);
  });
});

describe("Pencarian anggota di pemilih tag", () => {
  it("menampilkan semua anggota saat kolom cari kosong", () => {
    expect(filterMembersByQuery(members, "  ")).toHaveLength(3);
  });

  it("mencari potongan nama tanpa peduli kapital", () => {
    expect(filterMembersByQuery(members, "PRAT").map((member) => member.id)).toEqual([id(1)]);
  });

  it("ikut mencari berdasarkan jabatan", () => {
    expect(filterMembersByQuery(members, "bendahara").map((member) => member.id)).toEqual([id(3)]);
  });
});
