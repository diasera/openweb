import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_AUTH_PATHS, SESSION_COOKIE, VISITOR_COOKIE } from "@/lib/constants";
import { readPage } from "@/lib/admin/paging";
import type { MessageFilter } from "@/lib/admin/shapes";
import * as read from "@/lib/admin/sql";
import { eventPagePath } from "@/lib/agenda/calendar";
import { getCurrentAdmin, getOwnerSetupState, requireAdmin } from "@/lib/auth";
import { signSession, signVisitorToken } from "@/lib/auth/session";
import { writeDb } from "@/lib/db";
import { getBellState } from "@/lib/visitors";
import { storage } from "../mocks/storage";
import {
  ADMIN,
  ALBUM,
  EVENT,
  file,
  id,
  ids,
  MEMBER,
  PIN,
  POST,
  STORAGE_URL,
  stored,
  TRACK,
} from "./site";

const cookies = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookies.has(name) ? { value: cookies.get(name) } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`dialihkan ke ${path}`);
  },
}));
/** Tautan bertanda tangan diterbitkan layanan Storage, bukan database. */
const signed = (bucket: string, path: string) => storage.temporaryUrl(STORAGE_URL, bucket, path);

export function describeAdminReads() {
  describe("akun dan sesi", () => {
    const account = (over: object = {}) => ({
      sub: ADMIN(1),
      role: "admin" as const,
      name: "Admin Lama",
      username: "lama",
      ver: 3,
      ...over,
    });
    beforeEach(() => cookies.clear());

    it("pemilik lebih dulu, dan sandi tidak pernah ikut", async () => {
      const admins = await read.getAdmins();
      expect(admins.map((admin) => admin.username)).toEqual(["pemilik", "lama", "nonaktif"]);
      expect(admins[1]).toMatchObject({ permissions: { media: true }, session_version: 3 });
      expect(JSON.stringify(admins)).not.toContain("sandi");
      expect(await read.getAdminAccount(ADMIN(1))).toEqual(admins[1]);
      expect(await read.getAdminAccount(ADMIN(99))).toBeNull();
    });

    it("sesi yang sah dikenali, tanpa sesi database tidak disentuh", async () => {
      expect(await getCurrentAdmin()).toBeNull();
      cookies.set(SESSION_COOKIE, await signSession(account()));
      expect(await getCurrentAdmin()).toMatchObject({ id: ADMIN(1), name: "Admin Lama" });
    });

    it.each([
      ["versi sesinya sudah dicabut", { ver: 2 }],
      ["akunnya nonaktif", { sub: ADMIN(3), ver: 1 }],
      ["akunnya sudah dihapus", { sub: ADMIN(99) }],
    ])("ditolak bila %s", async (_, over) => {
      cookies.set(SESSION_COOKIE, await signSession(account(over)));
      expect(await getCurrentAdmin()).toBeNull();
      await expect(requireAdmin()).rejects.toThrow(`dialihkan ke ${ADMIN_AUTH_PATHS.login}`);
    });

    it("pendaftaran pemilik hanya terbuka selama belum ada pemilik", async () => {
      expect(await getOwnerSetupState()).toBe("exists");
      const setRole = (role: "admin" | "owner") =>
        writeDb().updateTable("admins").set({ role }).where("id", "=", ADMIN(2)).execute();
      await setRole("admin");
      expect(await getOwnerSetupState()).toBe("missing");
      await setRole("owner");
    });
  });

  it("satu halaman daftar beserta jumlah seluruhnya", async () => {
    const members = writeDb().selectFrom("members").select("id").orderBy("sort_order").orderBy("id");
    expect(await readPage(members, 1, 2)).toEqual({
      rows: [{ id: MEMBER(2) }, { id: MEMBER(1) }],
      total: 3,
      page: 1,
      totalPages: 2,
    });
    expect(await readPage(members, 2, 2)).toMatchObject({ rows: [{ id: MEMBER(3) }], total: 3 });
    expect(await readPage(members, 9, 2)).toMatchObject({ rows: [], total: 3, page: 9 });
    expect(await readPage(members.where("nim", "=", "0002"), 1, 2)).toMatchObject({ total: 1 });
  });

  describe("Pin", () => {
    it("antrean berisi semua status, terbaru dulu, dan bisa disaring", async () => {
      const all = await read.getAdminMedia();
      expect(ids(all.rows)).toEqual([7, 8, 4, 3, 2, 1, 5, 6].map(PIN));
      expect(all).toMatchObject({ total: 8, page: 1, totalPages: 1 });
      expect(ids((await read.getAdminMedia("rejected")).rows)).toEqual([PIN(8)]);
      expect(await read.getMediaStatusCounts()).toEqual({
        pending: 1,
        approved: 6,
        rejected: 1,
        all: 8,
      });
    });

    it("kartu lengkap dengan slide, tag menurut urutan direktori, dan lagunya", async () => {
      const { rows } = await read.getAdminMedia("approved");
      const [first, plain] = [PIN(1), PIN(4)].map((pin) => rows.find((row) => row.id === pin)!);
      expect(first.slides.map((slide) => slide.url)).toEqual(["1.jpg", "1b.jpg", "1c.jpg"].map(file));
      expect(first.tagged_members).toEqual([
        { id: MEMBER(2), name: "Raka Pratama" },
        { id: MEMBER(1), name: "Nadia Putri" },
      ]);
      expect(first.music).toEqual({
        track: {
          id: TRACK(1),
          title: "Senja",
          artist: "Band Uji",
          audio_url: file("senja.mp3"),
          mime_type: null,
          duration_seconds: 60,
          sort_order: 2,
        },
        startSeconds: 12,
        awaitingReview: false,
      });
      expect(plain).toMatchObject({ tagged_members: [], music: null, has_ip: false });
      expect(plain.slides).toHaveLength(1);
      // Lagu yang disembunyikan tetap terlihat oleh pengelola.
      expect(rows.find((row) => row.id === PIN(2))?.music?.track.title).toBe("Disembunyikan");
    });

    it("kiriman yang menunggu dibuka lewat tautan bertanda tangan, tanpa alamat IP", async () => {
      const { rows } = await read.getAdminMedia("pending");
      expect(rows[0]).toMatchObject({
        url: stored("media", "7.mp4"),
        has_ip: true,
        tagged_members: [{ id: MEMBER(1), name: "Nadia Putri" }],
        music: {
          track: { title: "Lagu Kiriman", audio_url: signed("music-inbox", "kiriman.mp3") },
          startSeconds: 5,
          awaitingReview: true,
        },
      });
      expect(rows[0].slides.map((slide) => slide.url)).toEqual([
        signed("media-inbox", "7.mp4"),
        signed("media-inbox", "7b.jpg"),
      ]);
      expect(rows[0]).not.toHaveProperty("ip_address");
      expect(JSON.stringify(rows)).not.toContain("storage_path");
    });

    it("editor menerima alamat kanonis dan alamat yang bisa dibuka", async () => {
      const pin = await read.getAdminEditableMedia(PIN(7));
      expect(pin).toMatchObject({ title: "Kemah Menunggu", member_ids: [MEMBER(1)], status: "pending" });
      expect(pin?.items.map((item) => [item.url, item.readUrl, item.type])).toEqual([
        [stored("media", "7.mp4"), signed("media-inbox", "7.mp4"), "video"],
        [stored("media", "7b.jpg"), signed("media-inbox", "7b.jpg"), "photo"],
      ]);
      const published = await read.getAdminEditableMedia(PIN(1));
      expect(published?.items.map((item) => item.readUrl)).toEqual(["1.jpg", "1b.jpg", "1c.jpg"].map(file));
      expect(await read.getAdminEditableMedia(PIN(99))).toBeNull();
      expect(await read.getAdminEditableMedia("bukan-id")).toBeNull();
    });

    it("komentar lintas Pin berhalaman, terbaru dulu", async () => {
      const first = await read.getAdminComments();
      expect(first).toMatchObject({ total: 131, page: 1, totalPages: 5 });
      expect(first.rows).toHaveLength(30);
      expect(first.rows[0]).toMatchObject({
        content: "Tidak boleh terlihat",
        has_ip: false,
        media: { id: PIN(7), status: "pending", url: signed("media-inbox", "7.mp4") },
      });
      expect(first.rows[1]).toMatchObject({
        content: "Komentar 1",
        has_ip: true,
        media: { id: PIN(1), title: "Pagi di Tenda", url: file("1.jpg") },
      });
      expect(first.rows[1]).not.toHaveProperty("ip_address");
      const last = await read.getAdminComments(5);
      expect(last.rows.map((comment) => comment.content).at(-1)).toBe("Komentar 130");
      expect(last.rows).toHaveLength(11);
    });
  });

  describe("album dan agenda", () => {
    it("album menghitung Pin yang tampil; judul acara draf butuh izin", async () => {
      const titles = async (options?: { includeDraftEvents: boolean }) =>
        (await read.getAdminAlbums(options)).map((album) => [
          album.slug,
          album.media_count,
          album.event_title,
        ]);
      expect(await titles()).toEqual([
        ["kosong", 0, null],
        ["kemah-dua", 0, "Sudah Lama"],
        ["kemah", 3, "Sudah Lama"],
      ]);
      expect((await titles({ includeDraftEvents: true }))[0]).toEqual(["kosong", 0, "Draf Rahasia"]);
      expect((await read.getAdminAlbumOptions())[0]).toEqual({ id: ALBUM(2), title: "Album Kosong" });
    });

    it("agenda memuat draf, pilihannya hanya bila berizin", async () => {
      const { result, fetchedAt } = await read.getAdminEvents();
      expect(ids(result.rows)).toEqual([1, 5, 3, 2, 4].map(EVENT));
      expect(result).toMatchObject({ total: 5, totalPages: 1 });
      expect(Math.abs(Date.now() - fetchedAt)).toBeLessThan(5_000);
      expect(ids(await read.getAdminEventOptions())).toEqual([1, 3, 2, 4].map(EVENT));
      expect(ids(await read.getAdminEventOptions({ includeDrafts: true }))).toContain(EVENT(5));
    });
  });

  it("artikel per status, dan isi lengkapnya untuk editor", async () => {
    const all = await read.getAdminPosts();
    expect(ids(all.rows).toSorted()).toEqual([1, 2, 3].map(POST));
    expect(all.rows[0]).not.toHaveProperty("content_html");
    expect(ids((await read.getAdminPosts("draft")).rows)).toEqual([POST(3)]);
    expect(await read.getPostStatusCounts()).toEqual({ all: 3, published: 2, draft: 1, archived: 0 });
    expect(await read.getPostById(POST(3))).toMatchObject({ content_html: "<p>Belum</p>", content_json: null });
    expect(await read.getPostById(POST(99))).toBeNull();
    expect(await read.getPostById("bukan-id")).toBeNull();
  });

  it("kotak pesan menurut tab, dengan alamat IP dan tanpa keterangan peramban mentah", async () => {
    const contents = async (filter?: MessageFilter) =>
      (await read.getAdminMessages(1, filter)).rows.map((message) => message.content);
    expect(await contents()).toEqual(["Terbaru", "Kemarin", "Lama tapi disorot"]);
    expect(await contents("pinned")).toEqual(["Lama tapi disorot"]);
    expect(await contents("unread")).toHaveLength(3);
    expect(await read.getMessageCounts()).toEqual({ all: 3, unread: 3, pinned: 1 });
    const { rows } = await read.getAdminMessages(1, "pinned");
    expect(rows[0]).toMatchObject({ ip_address: "203.0.113.2" });
    expect(rows[0]).not.toHaveProperty("user_agent");
  });

  it("pustaka lagu memuat yang disembunyikan, bukan kiriman yang belum ditinjau", async () => {
    const tracks = await read.getAdminMusicTracks();
    expect(tracks.map((track) => track.title)).toEqual(["Disembunyikan", "Aurora", "Senja"]);
  });

  describe("pengunjung", () => {
    it("yang terakhir terlihat lebih dulu, dengan tanda blokir", async () => {
      const { rows, total } = await read.getVisitors();
      expect(rows.map((visitor) => [visitor.id, visitor.is_banned])).toEqual([
        [id(8, 12), true],
        [id(8, 13), false],
        [id(8, 11), true],
      ]);
      expect(total).toBe(3);
      expect(rows[0]).toMatchObject({ device: { os: "Android" }, visit_count: 2 });
      expect(JSON.stringify(rows)).not.toContain("pengunjung-");
      expect(ids((await read.getVisitors(1, "bell")).rows)).toEqual([id(8, 13), id(8, 11)]);
    });

    it("IP yang diblokir beserta kunjungan terakhirnya", async () => {
      const { rows, total } = await read.getBannedIps();
      expect(total).toBe(2);
      expect(rows[0]).toMatchObject({ ip_address: "198.51.100.1", device: null, visit_count: null });
      expect(rows[1]).toMatchObject({
        reason: "Spam",
        created_by: ADMIN(2),
        device: { os: "Android" },
        visit_count: 2,
        last_seen_at: expect.any(String),
      });
    });

    it("hitungan dan status lonceng", async () => {
      expect(await read.getVisitorCounts()).toEqual({ all: 3, bell: 2, banned: 2, devices: 2 });
      expect(await read.isBellEnabled("pengunjung-a")).toBe(true);
      expect(await read.isBellEnabled("pengunjung-b")).toBe(false);
      expect(await read.isBellEnabled("belum-pernah-datang")).toBe(false);

      cookies.clear();
      expect(await getBellState()).toBe(false);
      const visitor = id(8, 99);
      await writeDb()
        .insertInto("visitors")
        .values({ visitor_id: visitor, notifications_enabled: true })
        .execute();
      cookies.set(VISITOR_COOKIE, (await signVisitorToken(visitor))!);
      expect(await getBellState()).toBe(true);
      await writeDb().deleteFrom("visitors").where("visitor_id", "=", visitor).execute();
    });

    it("pengumuman terkirim dan tautan cepat ke isi terbaru yang sudah terbit", async () => {
      expect((await read.getSentNotifications(1)).map((item) => item.title)).toEqual(["Kabar Baru"]);
      expect(await read.getQuickNotificationTargets()).toEqual([
        {
          kind: "blog",
          title: "Artikel baru: Panduan",
          body: "Baca selengkapnya di halaman Blog.",
          url: "/blog/panduan",
        },
        { kind: "blog", title: "Artikel baru: Cerita Kemah", body: "Ringkasan", url: "/blog/cerita-kemah" },
        {
          kind: "event",
          title: "Agenda: Rapat Besar",
          body: "Jangan lewatkan kegiatan di Aula. Simpan jadwalnya ke kalender.",
          url: eventPagePath(EVENT(1)),
        },
        {
          kind: "album",
          title: "Album baru: Album Kosong",
          body: "Lihat dokumentasi foto dan video terbaru.",
          url: "/album/kosong",
        },
        {
          kind: "album",
          title: "Album baru: Kemah Kedua",
          body: "Lihat dokumentasi foto dan video terbaru.",
          url: "/album/kemah-dua",
        },
      ]);
    });
  });

  describe("dasbor", () => {
    const everything = {
      mediaPending: 1,
      mediaApproved: 6,
      mediaTotal: 8,
      members: 3,
      messagesUnread: 3,
      messagesTotal: 3,
      visitors: 3,
      bellSubscribers: 2,
      postsPublished: 2,
      postsTotal: 3,
      eventsUpcoming: 2,
    };
    const nothing = Object.fromEntries(Object.keys(everything).map((name) => [name, 0]));

    it("izin statistik melihat semua angka, bukan isi antreannya", async () => {
      const dashboard = await read.getAdminDashboard(["stats"]);
      expect(dashboard).toMatchObject({ stats: everything, queue: [], messages: [] });
      expect(dashboard.push?.devices).toBe(2);
    });

    it("izin media hanya melihat antrean dan angkanya sendiri", async () => {
      const dashboard = await read.getAdminDashboard(["media"]);
      expect(dashboard.stats).toEqual({ ...nothing, mediaPending: 1, mediaApproved: 6, mediaTotal: 8 });
      expect(dashboard.queue).toEqual([
        expect.objectContaining({ id: PIN(7), url: signed("media-inbox", "7.mp4") }),
      ]);
      expect(dashboard).toMatchObject({ messages: [], push: null });
    });

    it("izin pesan melihat pesan terbaru yang belum dibaca lebih dulu", async () => {
      const dashboard = await read.getAdminDashboard(["pesan"]);
      expect(dashboard.messages.map((message) => message.content)).toEqual([
        "Terbaru",
        "Kemarin",
        "Lama tapi disorot",
      ]);
      expect(dashboard.queue).toEqual([]);
      expect(await read.getAdminDashboard([])).toEqual({
        stats: nothing,
        queue: [],
        messages: [],
        push: null,
        uploadsReady: null,
      });
    });

    it("hanya pemilik yang tahu apakah unggahan sudah aktif, dan push langsung siap", async () => {
      const dashboard = await read.getAdminDashboard(["setting", "pengunjung"]);
      expect(dashboard).toMatchObject({ uploadsReady: true, push: { ready: true } });
    });
  });

  it("database yang tidak bisa dibaca melempar galat, bukan dianggap belum login", async () => {
    cookies.set(
      SESSION_COOKIE,
      await signSession({ sub: "bukan-uuid", role: "admin", name: "x", username: "x", ver: 1 }),
    );
    await expect(getCurrentAdmin()).rejects.toThrow(/uuid/);
  });
}
