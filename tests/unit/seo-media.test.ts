import { describe, expect, it } from "vitest";
import { DEMO_SETTINGS } from "@/lib/data/demo";
import {
  albumPositions,
  mediaDescription,
  mediaSitemapVideo,
  mediaTitle,
  pinLabel,
} from "@/lib/seo/media";
import { mediaStructuredData } from "@/lib/seo/structured-data";
import { xmlEscape } from "@/lib/seo/xml";
import type { MediaRow } from "@/lib/types/database";

const settings = { ...DEMO_SETTINGS, site_name: "Ruang Uji", site_url: "https://contoh.test" };

function pin(overrides: Partial<MediaRow> = {}): MediaRow {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    type: "photo",
    title: null,
    category: "Kegiatan",
    url: "https://cdn.contoh.test/media/foto.jpg",
    mime_type: "image/jpeg",
    caption: null,
    uploader_name: "Nadia",
    status: "approved",
    is_pinned: false,
    allow_comments: true,
    source: "admin",
    width: 1200,
    height: 1600,
    ip_address: null,
    reviewed_by: null,
    reviewed_at: null,
    album_id: null,
    // 14.05 WIB (zona situs bawaan Asia/Jakarta).
    created_at: "2026-12-16T07:05:00.000Z",
    ...overrides,
  };
}

describe("Judul Pin", () => {
  it("memakai judul dari admin apa adanya", () => {
    expect(mediaTitle(pin({ title: "Upacara Bendera" }))).toBe("Upacara Bendera");
  });

  it("memakai caption bila judul kosong", () => {
    expect(mediaTitle(pin({ caption: "Latihan paduan suara di aula" }))).toBe(
      "Latihan paduan suara di aula",
    );
  });

  it("pin tanpa teks di album memakai urutan dan nama album", () => {
    expect(
      mediaTitle(pin({ album_id: "album-1" }), {
        albumTitle: "Study Tour Bali",
        albumPosition: 3,
      }),
    ).toBe("Foto ke-3 · Study Tour Bali");
  });

  it("pin tanpa teks di luar album memakai kategori, pengunggah, tanggal, dan jam", () => {
    expect(mediaTitle(pin())).toBe("Foto Kegiatan dari Nadia · 16 Des 2026, 14.05");
  });

  it("dua pin tanpa teks yang diunggah di hari yang sama tidak lagi berjudul kembar", () => {
    const morning = mediaTitle(pin({ created_at: "2026-12-16T02:10:00.000Z" }));
    const afternoon = mediaTitle(pin({ created_at: "2026-12-16T07:05:00.000Z" }));
    expect(morning).not.toBe(afternoon);
  });

  it("menyebut Video untuk pin video", () => {
    expect(mediaTitle(pin({ type: "video", uploader_name: null, category: null }))).toBe(
      "Video · 16 Des 2026, 14.05",
    );
  });
});

describe("Sebutan singkat Pin", () => {
  it("sama dengan judul bila pin bernama atau bernomor di album", () => {
    const context = { albumTitle: "Study Tour Bali", albumPosition: 3 };
    expect(pinLabel(pin({ title: "Upacara Bendera" }))).toBe("Upacara Bendera");
    expect(pinLabel(pin(), context)).toBe(mediaTitle(pin(), context));
  });

  it("memakai kategori dan nama depan tanpa tanggal dan jam", () => {
    expect(pinLabel(pin({ uploader_name: "Nadia Putri" }))).toBe("Kegiatan dari Nadia");
  });

  it("tidak menyebut pengunggah anonim", () => {
    expect(pinLabel(pin({ uploader_name: null }))).toBe("Kegiatan");
    expect(pinLabel(pin({ uploader_name: "Anonim" }))).toBe("Kegiatan");
    expect(pinLabel(pin({ uploader_name: null, category: null, type: "video" }))).toBe("Video");
  });
});

describe("Urutan Pin dalam album", () => {
  it("dihitung dari yang paling awal diunggah, apa pun urutan datanya", () => {
    const positions = albumPositions([
      { id: "c", created_at: "2026-12-03T00:00:00.000Z" },
      { id: "a", created_at: "2026-12-01T00:00:00.000Z" },
      { id: "b", created_at: "2026-12-02T00:00:00.000Z" },
    ]);
    expect([positions.get("a"), positions.get("b"), positions.get("c")]).toEqual([1, 2, 3]);
  });
});

describe("Deskripsi Pin", () => {
  it("memakai caption bila ada", () => {
    expect(mediaDescription(pin({ caption: "Latihan paduan suara di aula" }), settings)).toBe(
      "Latihan paduan suara di aula",
    );
  });

  it("menyebut urutan, kategori, album, pengunggah, dan tanggal untuk pin tanpa teks di album", () => {
    expect(
      mediaDescription(pin({ album_id: "album-1" }), settings, {
        albumTitle: "Study Tour Bali",
        albumPosition: 3,
      }),
    ).toBe(
      "Foto ke-3 kategori Kegiatan dalam album Study Tour Bali, diunggah oleh Nadia pada 16 Des 2026. Dokumentasi Ruang Uji.",
    );
  });

  it("menyertakan jam untuk pin tanpa teks di luar album", () => {
    expect(mediaDescription(pin(), settings)).toBe(
      "Foto kategori Kegiatan, diunggah oleh Nadia pada 16 Des 2026, 14.05. Dokumentasi Ruang Uji.",
    );
  });

  it("mendahulukan judul admin bila caption kosong", () => {
    expect(mediaDescription(pin({ title: "Upacara Bendera" }), settings)).toBe(
      "Upacara Bendera — foto kategori Kegiatan, diunggah oleh Nadia pada 16 Des 2026. Dokumentasi Ruang Uji.",
    );
  });
});

describe("Sitemap video", () => {
  it("meng-escape teks XML agar caption bertanda & tidak merusak sitemap", () => {
    expect(xmlEscape('Pentas "Seni" & <Musik>')).toBe(
      "Pentas &quot;Seni&quot; &amp; &lt;Musik&gt;",
    );
  });

  it("membuat entri video dengan thumbnail kartu Pin dan file video asli", () => {
    const video = pin({
      type: "video",
      title: "Pentas Seni & Musik",
      url: "https://cdn.contoh.test/media/klip.mp4",
      mime_type: "video/mp4",
    });
    expect(mediaSitemapVideo(video, settings)).toEqual({
      title: "Pentas Seni &amp; Musik",
      description:
        "Pentas Seni &amp; Musik — video kategori Kegiatan, diunggah oleh Nadia pada 16 Des 2026. Dokumentasi Ruang Uji.",
      thumbnail_loc: "https://contoh.test/api/og/pin/11111111-1111-4111-8111-111111111111",
      content_loc: "https://cdn.contoh.test/media/klip.mp4",
      publication_date: "2026-12-16T07:05:00.000Z",
    });
  });

  it("tidak membuat entri video untuk foto", () => {
    expect(mediaSitemapVideo(pin(), settings)).toBeUndefined();
  });
});

describe("Data terstruktur Pin video", () => {
  it("menjadi VideoObject dengan thumbnail kartu Pin", () => {
    const video = pin({
      type: "video",
      title: "Pentas Seni",
      url: "https://cdn.contoh.test/media/klip.mp4",
      mime_type: "video/mp4",
    });
    expect(mediaStructuredData(settings, video)).toMatchObject({
      "@type": "VideoObject",
      name: "Pentas Seni",
      thumbnailUrl: "https://contoh.test/api/og/pin/11111111-1111-4111-8111-111111111111",
      contentUrl: "https://cdn.contoh.test/media/klip.mp4",
      uploadDate: "2026-12-16T07:05:00.000Z",
    });
  });
});
