import { afterEach, describe, expect, it } from "vitest";
import { resolveDragTarget } from "@/components/motion/use-snap-track";
import { pinPhotoSizes, stageRatios } from "@/lib/media/display";
import { mediaDownloadHref } from "@/lib/media/download";
import { clearPinEntry, leavePinEntry, readPinEntry } from "@/lib/media/pin-entry";

const POTRET = 3 / 4;
const TINGGI = 9 / 16;
const LANSKAP = 4 / 3;

describe("Panggung foto Pin", () => {
  it("tidak naik turun untuk foto yang bentuknya hampir sama dengan sampul", () => {
    expect(stageRatios([LANSKAP, 3 / 2, LANSKAP])).toEqual([LANSKAP, LANSKAP, LANSKAP]);
    expect(stageRatios([POTRET, 4 / 5])).toEqual([POTRET, POTRET]);
  });

  it("menyesuaikan tinggi saat bentuk fotonya jelas berbeda", () => {
    expect(stageRatios([LANSKAP, POTRET, LANSKAP])).toEqual([LANSKAP, POTRET, LANSKAP]);
    expect(stageRatios([POTRET, TINGGI])).toEqual([POTRET, TINGGI]);
  });

  it("mempertahankan panggung untuk deretan foto mirip di tengah pin", () => {
    expect(stageRatios([LANSKAP, POTRET, 4 / 5, 3 / 2])).toEqual([
      LANSKAP,
      POTRET,
      POTRET,
      LANSKAP,
    ]);
  });

  it("meminta gambar selebar yang benar-benar tampil", () => {
    // Foto tinggi dibatasi tinggi layar, jadi lebarnya ikut rasionya.
    expect(pinPhotoSizes(TINGGI)).toContain("* 0.563");
    expect(pinPhotoSizes(TINGGI)).toMatch(/^\(max-width: 1023px\) min\(100vw, /);
  });
});

describe("Seretan tetikus pada rel geser", () => {
  it("pindah satu item bila cukup jauh atau cukup cepat", () => {
    expect(resolveDragTarget(2, -150, 0, 400)).toBe(3);
    expect(resolveDragTarget(2, 150, 0, 400)).toBe(1);
    expect(resolveDragTarget(2, -30, -900, 400)).toBe(3);
  });

  it("kembali ke tempat semula bila seretannya pendek dan pelan", () => {
    expect(resolveDragTarget(2, -40, -60, 400)).toBe(2);
    expect(resolveDragTarget(2, -40, 0, 0)).toBe(2);
  });

  it("tidak pernah melompati lebih dari satu item", () => {
    expect(resolveDragTarget(0, -2000, -9000, 400)).toBe(1);
  });
});

describe("Titipan geseran antar-Pin", () => {
  const pin = {
    id: "b",
    label: "Festival Lampion",
    stage: LANSKAP,
    preview: { id: "b", type: "photo", url: "", mime_type: null, width: 4, height: 3 },
  } as const;

  afterEach(clearPinEntry);

  it("hanya terbaca oleh pin yang dituju", () => {
    leavePinEntry({ pin, at: "last", stageHeight: 420 });
    expect(readPinEntry("a")).toBeNull();
    expect(readPinEntry("b")).toMatchObject({ at: "last", stageHeight: 420 });
  });

  it("hilang setelah dibersihkan, jadi kunjungan berikutnya mulai dari foto pertama", () => {
    leavePinEntry({ pin, at: "last", stageHeight: 420 });
    clearPinEntry();
    expect(readPinEntry("b")).toBeNull();
  });
});

describe("Unduh foto Pin", () => {
  const url = "https://contoh.test/storage/v1/object/public/media/public/foto.jpg";

  it("meminta penyimpanan mengirimnya sebagai unduhan bernama", () => {
    expect(mediaDownloadHref(url, "pin-1234-2")).toBe(`${url}?download=pin-1234-2.jpg`);
  });

  it("menjaga ekstensi asli berkasnya", () => {
    expect(mediaDownloadHref(url.replace(".jpg", ".mp4"), "pin")).toMatch(/\?download=pin\.mp4$/);
  });

  it("tidak menawarkan unduhan tanpa berkas asli", () => {
    expect(mediaDownloadHref("", "pin")).toBeNull();
    expect(mediaDownloadHref("bukan-url", "pin")).toBeNull();
  });
});
