import { describe, expect, it, onTestFinished } from "vitest";
import * as read from "@/lib/data/sql";
import { writeDb } from "@/lib/db";
import { orderPins } from "@/lib/media/pin-order";
import { ALBUM, EVENT, file, ids, MEMBER, PIN, POST } from "./site";

export function describePublicReads() {
  it("pengaturan situs terbaca utuh", async () => {
    expect(await read.getSettings()).toMatchObject({
      id: 1,
      site_name: "Situs Uji",
      misi: ["Satu", "Dua"],
      theme: { primary: "1 2 3" },
      hero_show_title: true,
    });
  });

  describe("anggota", () => {
    it("urut menurut pilihan admin, bisa dibatasi, dan dihitung", async () => {
      expect(ids(await read.getMembers())).toEqual([MEMBER(2), MEMBER(1), MEMBER(3)]);
      expect(ids(await read.getMembers(1))).toEqual([MEMBER(2)]);
      expect(await read.getMemberCount()).toBe(3);
    });

    it.each([
      ["slug", "nadia-putri", MEMBER(1)],
      ["UUID lama", MEMBER(2), MEMBER(2)],
      ["slug sebelum ganti nama", "salsa-lama", MEMBER(3)],
      ["slug yang tidak ada", "tidak-ada", null],
      ["teks sembarang", "a'; drop table members; --", null],
    ])("dikenali dari %s", async (_, key, expected) => {
      expect((await read.getMemberByProfileKey(key))?.id ?? null).toBe(expected);
    });

    it("riwayatnya menggabungkan Pin dan artikel yang tayang, terbaru dulu", async () => {
      const nadia = await read.getMemberByProfileKey("nadia-putri");
      const activity = await read.getMemberActivity(nadia!);
      expect(activity.map((item) => [item.kind, item.href])).toEqual([
        ["blog", "/blog/cerita-kemah"],
        ["media", `/pin/${PIN(3)}`],
        ["media", `/pin/${PIN(1)}`],
      ]);
      expect(activity[2]).toMatchObject({ title: "Pagi di Tenda", description: "Berkemah di bukit" });
    });

    it("yang ditandai urut seperti di direktori", async () => {
      const [pin, post] = await Promise.all([read.getMediaById(PIN(1)), read.getPostBySlug("cerita-kemah")]);
      expect(ids(await read.getMentionedMembersForMedia(pin!))).toEqual([MEMBER(2), MEMBER(1)]);
      expect(ids(await read.getMentionedMembersForPost(post!))).toEqual([MEMBER(1)]);
      const pairs = await read.getMediaMemberTagPairs();
      expect(pairs).toHaveLength(3);
      expect(pairs).not.toContainEqual({ member_id: MEMBER(1), media_id: PIN(7) });
    });
  });

  describe("Pin", () => {
    it("hanya yang tayang yang bisa dibuka, tanpa kolom pribadi", async () => {
      const pin = await read.getMediaById(PIN(1));
      expect(pin).toMatchObject({ title: "Pagi di Tenda", width: 1000, album_id: ALBUM(1) });
      expect(pin).not.toHaveProperty("ip_address");
      for (const hidden of [PIN(7), PIN(8), PIN(99), "bukan-id"]) {
        expect(await read.getMediaById(hidden)).toBeNull();
      }
    });

    it("sorotan dulu lalu terbaru, lengkap dengan jumlah slidenya", async () => {
      const all = await read.getApprovedMedia();
      expect(ids(all)).toEqual([2, 4, 3, 1, 5, 6].map(PIN));
      expect(all.find((pin) => pin.id === PIN(1))?.slide_count).toBe(3);
      expect(all[0].slide_count).toBe(1);
      expect(ids(await read.getApprovedMedia({ limit: 2, offset: 1 }))).toEqual([4, 3].map(PIN));
      expect(ids(await read.getApprovedMedia({ albumId: ALBUM(1) }))).toEqual([2, 3, 1].map(PIN));
      const [highlight, ...others] = await read.getApprovedMedia({ pinnedOnly: true, slideCounts: false });
      expect([highlight.id, others.length, "slide_count" in highlight]).toEqual([PIN(2), 0, false]);
    });

    it("sampul lalu slide menurut posisinya", async () => {
      const pin = await read.getMediaById(PIN(1));
      const slides = await read.getMediaSlides(pin!);
      expect(slides.map((slide) => slide.url)).toEqual(["1.jpg", "1b.jpg", "1c.jpg"].map(file));
      expect(Object.keys(slides[1]).sort()).toEqual(["height", "id", "mime_type", "type", "url", "width"]);
    });

    it("jumlah dan kategorinya hanya dari yang tayang", async () => {
      expect(await read.getApprovedMediaCount()).toBe(6);
      expect(await read.getApprovedMediaCount(ALBUM(1))).toBe(3);
      expect(await read.getApprovedMediaCategories()).toEqual(["Seni", "Malam", "kemah", "Kemah"]);
    });

    it("kenangan hari ini hanya dari tanggal yang sama di tahun sebelumnya", async () => {
      const uploadedToday = await writeDb()
        .insertInto("media")
        .values({ type: "photo", url: file("hari-ini.jpg"), status: "approved" })
        .returning("id")
        .executeTakeFirstOrThrow();
      onTestFinished(async () => {
        await writeDb().deleteFrom("media").where("id", "=", uploadedToday.id).execute();
      });
      expect(ids(await read.getMemoriesToday())).toEqual([PIN(5)]);
    });

    it("100 komentar terbaru disajikan kronologis dengan jumlah seluruhnya", async () => {
      const { comments, total } = await read.getComments(PIN(1));
      expect([comments.length, total]).toEqual([100, 130]);
      expect([comments[0].content, comments[99].content]).toEqual(["Komentar 100", "Komentar 1"]);
      expect(Object.keys(comments[0]).sort()).toEqual(["author_name", "content", "created_at", "id"]);
      expect(await read.getComments(PIN(7))).toEqual({ comments: [], total: 0 });
      expect(await read.getComments(PIN(4))).toEqual({ comments: [], total: 0 });
    });

    it("reaksi dihitung per jenis, dan tertutup untuk konten yang belum tayang", async () => {
      const counts = { heart: 0, fire: 0, clap: 0, laugh: 0, wow: 0 };
      const reactions = (kind: "media" | "blog", target: string) => read.getContentReactions(kind, target);
      expect(await reactions("media", PIN(1))).toEqual({
        available: true,
        demo: false,
        counts: { ...counts, heart: 2, wow: 1 },
      });
      expect((await reactions("blog", POST(1))).counts).toEqual({ ...counts, clap: 1 });
      expect((await reactions("media", PIN(7))).counts).toEqual(counts);
      expect((await reactions("blog", POST(3))).counts).toEqual(counts);
      expect((await reactions("media", "bukan-id")).available).toBe(false);
    });

    it("urutan geser dan pin tetangganya lengkap dengan konteks album", async () => {
      expect(orderPins(await read.getPinOrderRows())).toEqual([4, 2, 3, 1, 5, 6].map(PIN));
      const cards = await read.getPinCards([PIN(1), PIN(5), PIN(7)]);
      expect(ids(cards).sort()).toEqual([PIN(1), PIN(5)]);
      const [inAlbum, alone] = [PIN(1), PIN(5)].map((pin) => cards.find((card) => card.id === pin)!);
      expect(inAlbum.seo).toEqual({ albumTitle: "Kemah Bersama", albumPosition: 1 });
      expect(inAlbum.slides.map((slide) => slide.url)).toEqual(["1.jpg", "1b.jpg", "1c.jpg"].map(file));
      expect([alone.seo, alone.slides.length]).toEqual([{}, 1]);
      expect(await read.getPinCards([])).toEqual([]);
    });

    it("sitemap memakai tanggal perubahan isi dan nomor urut album yang sama", async () => {
      const media = await read.getSitemapMedia(10);
      expect(ids(media)).toEqual([2, 4, 3, 1, 5, 6].map(PIN));
      expect(media.map((pin) => pin.seo.albumPosition)).toEqual([2, undefined, 3, 1, undefined, undefined]);
      for (const pin of media) {
        expect(pin.updated_at).toMatch(/^\d{4}-\d\d-\d\dT.+\+00:00$/);
        expect((await read.getPinAlbum(pin.album_id, pin.id)).seo).toEqual(pin.seo);
      }
      expect(await read.getSitemapMedia(2)).toHaveLength(2);
    });
  });

  describe("galeri", () => {
    const page = (options: Partial<Parameters<typeof read.getApprovedMediaPage>[0]> = {}) =>
      read.getApprovedMediaPage({ limit: 24, offset: 0, aspect: "all", ...options });

    it("satu halaman dengan hitungan seluruh koleksi", async () => {
      const first = await page({ limit: 2 });
      expect(ids(first.items)).toEqual([2, 4].map(PIN));
      expect(first).toMatchObject({ total: 6, photoTotal: 5, videoTotal: 1, hasAnyVideos: true });
      expect(first.items[1]).toMatchObject({ slide_count: 1, title: "100% Asli_nya" });
      // Bentuknya sama dengan daftar biasa, sampai format tanggalnya.
      const [, same] = await read.getApprovedMedia({ limit: 2 });
      expect(first.items[1]).toEqual(same);
      expect(await page({ offset: 50 })).toMatchObject({ items: [], total: 6 });
    });

    it.each([
      ["jenis", { type: "video" }, [3], 0, 1],
      ["kategori tanpa beda huruf besar", { category: "KEMAH" }, [2, 1], 2, 0],
      ["potret", { aspect: "portrait" }, [1, 5], 2, 0],
      ["lanskap", { aspect: "landscape" }, [2], 1, 0],
      ["banyak foto", { aspect: "carousel" }, [1], 1, 0],
      ["kata lintas kolom", { query: "kemah raka" }, [2], 1, 0],
      ["potongan kata", { query: "bUKit" }, [1], 1, 0],
      ["tanda khusus apa adanya", { query: "100%" }, [4], 1, 0],
      ["garis bawah apa adanya", { query: "i_n" }, [4], 1, 0],
      ["gabungan saringan", { category: "Kemah", aspect: "portrait" }, [1], 1, 0],
      ["isi yang belum tayang", { query: "Menunggu" }, [], 0, 0],
    ] as const)("menyaring menurut %s", async (_, options, expected, photos, videos) => {
      const result = await page(options);
      expect(ids(result.items)).toEqual(expected.map(PIN));
      expect(result).toMatchObject({
        total: expected.length,
        photoTotal: photos,
        videoTotal: videos,
        hasAnyVideos: true,
      });
    });
  });

  describe("album dan agenda", () => {
    it("kartu album memakai sampul Pin terbarunya, urut dari yang paling baru terisi", async () => {
      const albums = await read.getAlbumSummaries();
      expect(albums.map((album) => [album.slug, album.media_count, album.cover_url])).toEqual([
        ["kosong", 0, null],
        ["kemah-dua", 0, null],
        ["kemah", 3, file("3.mp4")],
      ]);
      expect(albums[2]).toMatchObject({ cover_type: "video", latest_media_at: expect.any(String) });
      expect(albums[0]).toMatchObject({ cover_type: null, latest_media_at: null });
    });

    it.each([
      ["kemah", ALBUM(1)],
      ["kemping", ALBUM(1)],
      ["tidak-ada", null],
    ])("album %s dibuka dari slug sekarang atau slug lamanya", async (slug, expected) => {
      const album = await read.getAlbumBySlug(slug);
      expect(album?.id ?? null).toBe(expected);
      expect(album ?? {}).not.toHaveProperty("created_by");
    });

    it("album sebuah Pin dan sebuah acara", async () => {
      const { album, seo } = await read.getPinAlbum(ALBUM(1), PIN(3));
      expect([album?.slug, seo]).toEqual(["kemah", { albumTitle: "Kemah Bersama", albumPosition: 3 }]);
      expect(await read.getPinAlbum(null, PIN(4))).toEqual({ album: null, seo: {} });
      expect((await read.getAlbumForEvent(EVENT(4)))?.id).toBe(ALBUM(3));
      expect(await read.getAlbumForEvent(EVENT(1))).toBeNull();
      expect(await read.getAlbumForEvent("bukan-id")).toBeNull();
        expect(await read.getEventAlbumLinks()).toEqual([
        { event_id: EVENT(5), slug: "kosong", title: "Album Kosong" },
        { event_id: EVENT(4), slug: "kemah-dua", title: "Kemah Kedua" },
        { event_id: EVENT(4), slug: "kemah", title: "Kemah Bersama" },
      ]);
    });

    it("acara tanpa jam selesai dianggap masih berlangsung selama durasi bawaannya", async () => {
      expect(ids(await read.getUpcomingEvents(20))).toEqual([2, 3, 1].map(EVENT));
      expect(ids(await read.getUpcomingEvents(1))).toEqual([EVENT(2)]);
      expect(ids(await read.getPastEvents(20))).toEqual([EVENT(4)]);
      expect(await read.getPublishedEventCount()).toBe(4);
      expect((await read.getEventById(EVENT(1)))?.title).toBe("Rapat Besar");
      expect(await read.getEventById(EVENT(5))).toBeNull();
      expect(await read.getEventById("bukan-id")).toBeNull();
    });
  });

  describe("artikel", () => {
    it("daftar kartu terbaru dulu, bisa disaring dan dihitung", async () => {
      const cards = await read.getPublishedPosts(10, 0);
      expect(ids(cards)).toEqual([2, 1].map(POST));
      expect(cards[0]).toMatchObject({ reading_minutes: 1, category: "Tips" });
      expect(cards[0]).not.toHaveProperty("content_html");
      expect(ids(await read.getPublishedPosts(1, 1))).toEqual([POST(1)]);
      expect(ids(await read.getPublishedPosts(10, 0, { tag: "kemah" }))).toEqual([POST(1)]);
      expect(ids(await read.getPublishedPosts(10, 0, { category: "Tips", tag: "alam" }))).toEqual([POST(2)]);
      expect(await read.getPublishedPostCount({ tag: "alam" })).toBe(2);
      expect(await read.getPublishedPostCount({ category: "Rahasia" })).toBe(0);
      expect(await read.getPublishedPostCategories()).toEqual(["Tips", "Cerita"]);
      expect(await read.getPublishedPostsForSitemap(1)).toEqual([
        { slug: "panduan", updated_at: expect.any(String), published_at: expect.any(String), cover_image_url: null },
      ]);
    });

    it.each([
      ["cerita-kemah", POST(1)],
      ["kisah", POST(1)],
      ["draf-kemah", null],
    ])("artikel %s dibuka hanya bila sudah terbit", async (slug, expected) => {
      const post = await read.getPostBySlug(slug);
      expect(post?.id ?? null).toBe(expected);
      if (post) expect(post).toMatchObject({ content_text: "Kami berkemah", tags: ["kemah", "alam"] });
    });
  });

  it("pesan disorot lebih dulu, tanpa alamat IP", async () => {
    const messages = await read.getPublicMessages();
    expect(messages.map((message) => message.content)).toEqual(["Lama tapi disorot", "Terbaru", "Kemarin"]);
    expect(Object.keys(messages[0]).sort()).toEqual(["content", "created_at", "id", "likes"]);
    expect(await read.getPublicMessages({ limit: 5, pinnedOnly: true })).toHaveLength(1);
    expect(await read.getPublicMessageCount()).toBe(3);
  });

  it("pengumuman terbaru hanya selama masih dalam jendela waktunya", async () => {
    expect((await read.getNotifications(30)).map((item) => item.title)).toEqual(["Kabar Baru", "Kabar Lama"]);
    expect((await read.getLatestAnnouncement(72))?.title).toBe("Kabar Baru");
    expect(await read.getLatestAnnouncement(0)).toBeNull();
  });

  it("lagu yang disembunyikan tidak terdengar di mana pun", async () => {
    expect((await read.getPublicMusicTracks()).map((track) => track.title)).toEqual(["Senja"]);
    const library = await read.getMusicLibrary();
    expect(library.tracks.map((track) => [track.title, track.content_hash])).toEqual([
      ["Aurora", null],
      ["Senja", "a".repeat(64)],
    ]);
    expect(library.acceptsUploads).toBe(true);
    expect(await read.getPinMusic(PIN(1))).toEqual({
      track: expect.objectContaining({ title: "Senja", duration_seconds: 60 }),
      startSeconds: 12,
    });
    for (const silent of [PIN(2), PIN(4), PIN(7), "bukan-id"]) {
      expect(await read.getPinMusic(silent)).toBeNull();
    }
  });

  describe("pencarian", () => {
    const search = async (words: string, limit = 5) =>
      (await read.searchSite(words, limit)).map((hit) => [hit.kind, hit.title]);

    it("menemukan kata berimbuhan di semua jenis isi yang tayang", async () => {
      const hits = await search("kemah");
      expect(hits).toContainEqual(["media", "Pagi di Tenda"]);
      expect(hits).toContainEqual(["blog", "Cerita Kemah"]);
      expect(hits).toContainEqual(["blog", "Panduan"]);
      expect(hits).toContainEqual(["album", "Kemah Bersama"]);
      expect(hits).toContainEqual(["event", "Rapat Besar"]);
      expect(JSON.stringify(hits)).not.toMatch(/Draf|Menunggu|Ditolak/);
      // Judul lebih bernilai daripada isi.
      expect(hits.findIndex(([, title]) => title === "Cerita Kemah")).toBeLessThan(
        hits.findIndex(([, title]) => title === "Panduan"),
      );
    });

    it("melengkapi dengan potongan kata, dan memberi judul cadangan", async () => {
      expect(await search("adia")).toEqual([["member", "Nadia Putri"]]);
      expect(await search("nadia put")).toEqual([["member", "Nadia Putri"]]);
      expect(await search("Raka")).toEqual([
        ["member", "Raka Pratama"],
        ["media", "Media"],
      ]);
      expect(await search("0002")).toEqual([["member", "Raka Pratama"]]);
    });

    it("tanda khusus dibaca apa adanya dan tidak merusak kueri", async () => {
      expect(await search("100%")).toEqual([["media", "100% Asli_nya"]]);
      expect(await search("i_n")).toEqual([["media", "100% Asli_nya"]]);
      for (const words of ["%%", "' or 1=1 --", "& | ! ( )", "\\", ":*", "🏕️🏕️"]) {
        expect(await search(words)).toEqual([]);
      }
    });

    it("dibatasi per jenis", async () => {
      expect((await search("kemah", 1)).map(([kind]) => kind)).toEqual(["media", "blog", "album", "event"]);
    });
  });
}
