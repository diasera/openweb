import { afterEach, describe, expect, it, vi } from "vitest";
import { filterMediaCollection, getApprovedMediaPage } from "@/lib/data/media";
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
    ip_address: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: `2026-10-${day}T10:00:00.000Z`,
    slide_count: 1,
    ...overrides,
  };
}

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
    const page1 = filterMediaCollection(collection, { limit: 24, offset: 0 });
    expect(page1.items).toHaveLength(24);
    expect(page1.total).toBe(25);
    expect(page1.photoTotal).toBe(24);
    expect(page1.videoTotal).toBe(1);
    expect(page1.hasAnyVideos).toBe(true);

    // Pencarian teks menemukan video #25 dari halaman pertama dan tidak membocorkan item pending
    const searchRes = filterMediaCollection(collection, {
      limit: 24,
      offset: 0,
      query: "aftermovie",
    });
    expect(searchRes.total).toBe(1);
    expect(searchRes.videoTotal).toBe(1);
    expect(searchRes.photoTotal).toBe(0);
    expect(searchRes.items[0]?.id).toBe("media-025");

    const pendingRes = filterMediaCollection(collection, {
      limit: 24,
      offset: 0,
      query: "Moderasi",
    });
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

    const portrait = filterMediaCollection(collection, { aspect: "portrait" });
    expect(portrait.items.map((i) => i.id)).toEqual(["media-001"]);

    const landscape = filterMediaCollection(collection, { aspect: "landscape" });
    expect(landscape.items.map((i) => i.id)).toEqual(["media-002"]);

    const carousel = filterMediaCollection(collection, { aspect: "carousel" });
    expect(carousel.items.map((i) => i.id)).toEqual(["media-002"]);
  });
});

describe("Pembacaan halaman galeri", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function serveGallery(reply: (url: URL, init: RequestInit) => Response) {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://gallery.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "demo-key");
    const request = vi.fn(async (url: string, init: RequestInit) => reply(new URL(url), init));
    vi.stubGlobal("fetch", request);
    return request;
  }

  it("mengirim semua filter sekaligus dan mempertahankan jumlah slide", async () => {
    const card = makeMedia(601, { slide_count: 4 });
    const request = serveGallery(() => Response.json({
      items: [card], total: 25, photoTotal: 25, videoTotal: 0, hasAnyVideos: true,
    }));
    const result = await getApprovedMediaPage({
      query: "  Lomba (100%)  ", type: "photo", category: "Kegiatan",
      aspect: "carousel", offset: 24,
    });
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0]!;
    expect(new URL(url).pathname).toBe("/rest/v1/rpc/gallery_media_page");
    expect(JSON.parse(String(init.body))).toEqual({
      p_limit: 24, p_offset: 24, p_query: "Lomba (100%)", p_type: "photo",
      p_category: "Kegiatan", p_aspect: "carousel",
    });
    expect(result.items).toEqual([card]);
    expect(result.total).toBe(25);
  });

  it("pada skema lama membaca sampai potret ke-601 meski respons dipotong per 100 baris", async () => {
    const offsets: number[] = [];
    serveGallery((url, init) => {
      if (url.pathname.endsWith("/rpc/gallery_media_page")) {
        return Response.json({ code: "PGRST202", message: "RPC belum tersedia" }, { status: 404 });
      }
      if (url.pathname.endsWith("/media_slides")) return Response.json([]);
      if (init.method === "HEAD") {
        const total = url.searchParams.has("type") ? 0 : 601;
        return new Response(null, { headers: { "content-range": "*/" + total } });
      }
      const start = Number(url.searchParams.get("offset"));
      offsets.push(start);
      return Response.json(Array.from({ length: Math.min(100, 601 - start) }, (_, i) => {
        const index = start + i + 1;
        return makeMedia(index, { height: index === 601 ? 1600 : 800 });
      }));
    });
    const result = await getApprovedMediaPage({ aspect: "portrait" });
    expect(offsets).toEqual([0, 100, 200, 300, 400, 500, 600]);
    expect(result.total).toBe(1);
    expect(result.items[0]?.id).toBe("media-601");
  });

  it("memeriksa semua halaman slide pada skema lama sebelum memilih kartu", async () => {
    const cards = [makeMedia(1), makeMedia(2), makeMedia(3)];
    const offsets: number[] = [];
    serveGallery((url, init) => {
      if (url.pathname.endsWith("/rpc/gallery_media_page")) {
        return Response.json({ code: "PGRST202", message: "RPC belum tersedia" }, { status: 404 });
      }
      if (url.pathname.endsWith("/media_slides")) {
        const start = Number(url.searchParams.get("offset"));
        offsets.push(start);
        const ids = ["media-001", "media-001", "media-003"];
        return Response.json(
          ids.slice(start, start + 2).map((media_id) => ({ media_id })),
          { headers: { "content-range": start === 0 ? "0-1/3" : "2-2/3" } },
        );
      }
      if (init.method === "HEAD") {
        const total = url.searchParams.has("type") ? 0 : cards.length;
        return new Response(null, { headers: { "content-range": "*/" + total } });
      }
      return Response.json(cards);
    });
    const result = await getApprovedMediaPage({ aspect: "carousel", limit: 1, offset: 1 });
    expect(offsets).toEqual([0, 2]);
    expect(result.total).toBe(2);
    expect(result.items).toMatchObject([{ id: "media-003", slide_count: 2 }]);
  });
});
