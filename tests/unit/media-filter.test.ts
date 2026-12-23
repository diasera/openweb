import { describe, expect, it } from "vitest";
import type { GalleryQuery } from "@/lib/data";
import { filterMediaCollection } from "@/lib/data/demo";
import type { MediaWithSlideCount } from "@/lib/media/slides";

function makeMedia(
  index: number,
  overrides: Partial<MediaWithSlideCount> = {},
): MediaWithSlideCount {
  const day = String(Math.max(1, 28 - (index % 27))).padStart(2, "0");
  return {
    id: `media-${String(index).padStart(3, "0")}`,
    type: "photo",
    title: `Foto Kegiatan ${index}`,
    category: "Kegiatan",
    url: `/sample-${index}.jpg`,
    mime_type: "image/jpeg",
    caption: `Dokumentasi ke-${index}`,
    uploader_name: "Nadia",
    status: "approved",
    is_pinned: false,
    allow_comments: true,
    source: "public",
    width: 1200,
    height: 1600,
    album_id: null,
    created_at: `2026-10-${day}T10:00:00.000Z`,
    slide_count: 1,
    ...overrides,
  };
}

const gallery = (options: Partial<GalleryQuery> = {}): GalleryQuery => ({
  limit: 24,
  offset: 0,
  aspect: "all",
  ...options,
});

describe("Pencarian & filter penuh koleksi Galeri (sebelum paginasi)", () => {
  it("menemukan satu-satunya video di posisi ke-25 langsung dari halaman pertama", () => {
    const collection: MediaWithSlideCount[] = [
      ...Array.from({ length: 24 }, (_, idx) =>
        makeMedia(idx + 1, {
          created_at: `2026-11-${String(24 - idx).padStart(2, "0")}T10:00:00.000Z`,
        }),
      ),
      makeMedia(25, {
        type: "video",
        title: "Aftermovie Malam Puncak",
        caption: "Rekaman konser penutup",
        width: 1920,
        height: 1080,
        created_at: "2026-09-01T10:00:00.000Z",
      }),
      makeMedia(26, {
        type: "video",
        title: "Video Rahasia Menunggu Moderasi",
        status: "pending",
        created_at: "2026-12-01T10:00:00.000Z",
      }),
    ];

    // Halaman 1 tanpa filter: 24 item foto, namun hasAnyVideos tetap true!
    const page1 = filterMediaCollection(collection, gallery());
    expect(page1.items).toHaveLength(24);
    expect(page1.total).toBe(25);
    expect(page1.photoTotal).toBe(24);
    expect(page1.videoTotal).toBe(1);
    expect(page1.hasAnyVideos).toBe(true);

    // Pencarian teks menemukan video #25 dari halaman pertama dan tidak membocorkan item pending
    const searchRes = filterMediaCollection(collection, gallery({ query: "aftermovie" }));
    expect(searchRes.total).toBe(1);
    expect(searchRes.videoTotal).toBe(1);
    expect(searchRes.photoTotal).toBe(0);
    expect(searchRes.items[0]?.id).toBe("media-025");

    const pendingRes = filterMediaCollection(collection, gallery({ query: "Moderasi" }));
    expect(pendingRes.total).toBe(0);
    expect(pendingRes.items).toHaveLength(0);
  });

  it("menyaring bentuk visual (Potret, Lanskap, Slide) dan menjaga urutan pin sematan", () => {
    const collection: MediaWithSlideCount[] = [
      makeMedia(1, {
        is_pinned: true,
        width: 1000,
        height: 1500,
        slide_count: 1,
      }),
      makeMedia(2, {
        width: 1920,
        height: 1080,
        slide_count: 4,
      }),
      makeMedia(3, {
        width: 1080,
        height: 1080,
        slide_count: 1,
      }),
    ];

    const portrait = filterMediaCollection(collection, gallery({ aspect: "portrait" }));
    expect(portrait.items.map((i) => i.id)).toEqual(["media-001"]);

    const landscape = filterMediaCollection(collection, gallery({ aspect: "landscape" }));
    expect(landscape.items.map((i) => i.id)).toEqual(["media-002"]);

    const carousel = filterMediaCollection(collection, gallery({ aspect: "carousel" }));
    expect(carousel.items.map((i) => i.id)).toEqual(["media-002"]);
  });
});
