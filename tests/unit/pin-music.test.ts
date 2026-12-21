import { describe, expect, it } from "vitest";
import {
  PIN_MUSIC_MAX_START_SECONDS,
  clampMusicStart,
  filterMusicByQuery,
  mergeGuestTracks,
} from "@/lib/music/pin-music";
import { matchesSearchText } from "@/lib/utils/search-text";

const tracks = [
  { id: "a", title: "Lagu Pagi", artist: "Band Kelas" },
  { id: "b", title: "Senja Kampus", artist: null },
  { id: "c", title: "Café Malam", artist: "Duo Akustik" },
];

describe("Titik mulai musik Pin", () => {
  it("membulatkan ke bawah ke detik utuh", () => {
    expect(clampMusicStart(42.9, 180)).toBe(42);
  });

  it("menolak nilai negatif atau bukan angka", () => {
    expect(clampMusicStart(-5, 180)).toBe(0);
    expect(clampMusicStart(Number.NaN, 180)).toBe(0);
  });

  it("menyisakan beberapa detik sebelum lagu habis", () => {
    expect(clampMusicStart(179, 180)).toBe(175);
  });

  it("tetap dibatasi walau durasi lagu belum diketahui", () => {
    expect(clampMusicStart(99_999, null)).toBe(PIN_MUSIC_MAX_START_SECONDS);
  });
});

describe("Antrean lagu tamu di pemutar global", () => {
  it("menambahkan lagu Pin di akhir playlist", () => {
    const merged = mergeGuestTracks([tracks[0]], [tracks[1]]);
    expect(merged.map((track) => track.id)).toEqual(["a", "b"]);
  });

  it("tidak menggandakan lagu yang sudah ada di playlist", () => {
    const merged = mergeGuestTracks([tracks[0], tracks[1]], [tracks[1], tracks[1]]);
    expect(merged.map((track) => track.id)).toEqual(["a", "b"]);
  });
});

describe("Pencarian pustaka musik", () => {
  it("mencari judul atau artis tanpa peduli kapital dan aksen", () => {
    expect(filterMusicByQuery(tracks, "cafe").map((track) => track.id)).toEqual(["c"]);
    expect(filterMusicByQuery(tracks, "BAND").map((track) => track.id)).toEqual(["a"]);
  });

  it("menampilkan semua lagu saat kolom cari kosong", () => {
    expect(filterMusicByQuery(tracks, " ")).toHaveLength(3);
  });
});

describe("Pencocok teks pencarian bersama", () => {
  it("mengabaikan bagian kosong dan tanda baca", () => {
    expect(matchesSearchText(["Nur-Haeni", null, undefined], "nur haeni")).toBe(true);
    expect(matchesSearchText(["Hafizah"], "zah")).toBe(true);
    expect(matchesSearchText(["Hafizah"], "dimas")).toBe(false);
  });
});
