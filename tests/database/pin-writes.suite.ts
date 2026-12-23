import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { songFileUrl } from "@/lib/media/files";
import {
  approvePin,
  createPin,
  rejectPin,
  removePin,
  savePin,
} from "@/lib/media/pins";
import {
  type NewPin,
  type PinEdit,
  type PinFile,
  pinFilesInUse,
  setPinAlbum,
  setPinHighlight,
} from "@/lib/store/pins";
import {
  addSong,
  deleteSong,
  moveSong,
  type NewSong,
  renameSong,
  songFilesInUse,
  toggleSong,
} from "@/lib/store/songs";
import { revalidateTag } from "../mocks/next";
import { storage } from "../mocks/storage";
import { ADMIN, ALBUM, MEMBER, PIN, type Site, stored, TRACK } from "./site";

vi.mock("next/cache", () => import("../mocks/next"));

const { media, mediaInbox, music, musicInbox } = STORAGE_BUCKETS;

const photo = (path: string): PinFile => ({
  type: "photo",
  url: stored("media", path),
  mime_type: "image/webp",
  width: 800,
  height: 600,
});
const newPin = (over: Partial<NewPin> = {}): NewPin => ({
  files: [photo("a.webp")],
  details: {
    title: "Pin Baru",
    caption: null,
    category: null,
    uploader_name: "Tamu",
    allow_comments: true,
  },
  memberIds: [],
  music: null,
  ip: "203.0.113.50",
  adminId: null,
  ...over,
});
const song = (path: string, over: Partial<NewSong> = {}): NewSong => ({
  title: "Lagu Baru",
  artist: null,
  path,
  url: songFileUrl(path),
  mimeType: "audio/mpeg",
  durationSeconds: 40,
  contentHash: null,
  ...over,
});

export function describePinWrites({ query, breakTable }: Site) {
  describe("Pin dan lagu", () => {
    /** Berkas situs contoh sebelum ujinya dimulai. */
    let filesBefore: string[];
    beforeEach(() => {
      filesBefore = storage.files();
      storage.put(mediaInbox, "a.webp", "b.webp");
      storage.put(musicInbox, "baru.mp3");
      revalidateTag.mockClear();
    });

    const pin = async (pinId: string) =>
      (
        await query<Record<string, unknown>>(
          `select status, source, title, url, is_pinned, reviewed_by, ip_address, album_id,
             music_track_id, music_start_seconds, reviewed_at is not null as reviewed
           from public.media where id = $1`,
          [pinId],
        )
      )[0];
    const pinTitled = async (title: string) =>
      (await query<{ id: string }>("select id from public.media where title = $1", [title]))[0]?.id;
    const slides = async (pinId: string) =>
      (
        await query<{ url: string }>(
          "select url from public.media_slides where media_id = $1 order by position",
          [pinId],
        )
      ).map((row) => row.url);
    const tags = async (pinId: string) =>
      (
        await query<{ member: string }>(
          "select member_id as member from public.member_mentions where media_id = $1 order by member_id",
          [pinId],
        )
      ).map((row) => row.member);
    const track = async (where: string) =>
      (
        await query<Record<string, unknown>>(
          `select id, is_active, in_playlist, sort_order, pending_media_id, created_by
           from public.music_tracks where ${where}`,
        )
      )[0];
    const pinCount = async () =>
      (await query<{ n: number }>("select count(*)::int as n from public.media"))[0].n;
    /** Berkas selain yang sudah ada di situs contoh. */
    const newFiles = () => storage.files().filter((path) => !filesBefore.includes(path));

    describe("membuat Pin", () => {
      it("kiriman pengunjung menunggu ditinjau, lengkap dengan slide, tag, dan musiknya", async () => {
        const created = await createPin(
          newPin({
            files: [photo("a.webp"), photo("b.webp")],
            memberIds: [MEMBER(2), MEMBER(99), MEMBER(1), MEMBER(2)],
            music: { trackId: TRACK(1), startSeconds: 58 },
          }),
        );
        expect(created).toEqual({ ok: true, data: { approved: false } });
        const pinId = await pinTitled("Pin Baru");
        expect(await pin(pinId)).toMatchObject({
          status: "pending",
          source: "public",
          url: stored("media", "a.webp"),
          ip_address: "203.0.113.50",
          reviewed_by: null,
          reviewed: false,
          music_track_id: TRACK(1),
        });
        expect(await slides(pinId)).toEqual([stored("media", "b.webp")]);
        expect(await tags(pinId)).toEqual([MEMBER(1), MEMBER(2)]);
        expect(newFiles()).toEqual([
          `${mediaInbox}/a.webp`,
          `${mediaInbox}/b.webp`,
          `${musicInbox}/baru.mp3`,
        ]);
      });

      it("titik mulai lagu tidak melewati durasinya", async () => {
        await createPin(newPin({ music: { trackId: TRACK(1), startSeconds: 500 } }));
        const { music_start_seconds: start } = await pin(await pinTitled("Pin Baru"));
        expect(start).toBeLessThan(60);
      });

      it("lagu pustaka yang sudah disembunyikan dilewati, Pin-nya tetap tersimpan", async () => {
        expect((await createPin(newPin({ music: { trackId: TRACK(3), startSeconds: 3 } }))).ok).toBe(
          true,
        );
        expect(await pin(await pinTitled("Pin Baru"))).toMatchObject({
          music_track_id: null,
          music_start_seconds: 0,
        });
      });

      it("lagu yang diunggah bersamanya menunggu privat", async () => {
        await createPin(newPin({ music: { ...song("baru.mp3"), startSeconds: 7 } }));
        const pinId = await pinTitled("Pin Baru");
        const pending = await track("title = 'Lagu Baru'");
        expect(pending).toMatchObject({
          is_active: false,
          in_playlist: false,
          pending_media_id: pinId,
          created_by: null,
        });
        expect(await pin(pinId)).toMatchObject({
          music_track_id: pending.id,
          music_start_seconds: 7,
        });
        expect(storage.files()).toContain(`${musicInbox}/baru.mp3`);
      });

      it("berkas lagu yang sudah ada di pustaka tidak disimpan lagi", async () => {
        const twin = song("baru.mp3", { contentHash: "a".repeat(64) });
        await createPin(newPin({ music: { ...twin, startSeconds: 7 } }));
        expect(await pin(await pinTitled("Pin Baru"))).toMatchObject({
          music_track_id: TRACK(1),
          music_start_seconds: 7,
        });
        expect(await track("title = 'Lagu Baru'")).toBeUndefined();
        expect(storage.files()).not.toContain(`${musicInbox}/baru.mp3`);
      });

      it("kiriman admin langsung tayang beserta lagunya", async () => {
        const upload = { ...song("baru.mp3"), startSeconds: 0 };
        const created = await createPin(
          newPin({ files: [photo("a.webp"), photo("b.webp")], music: upload, adminId: ADMIN(1) }),
        );
        expect(created).toEqual({ ok: true, data: { approved: true } });
        const pinId = await pinTitled("Pin Baru");
        const published = await track("title = 'Lagu Baru'");
        expect(await pin(pinId)).toMatchObject({
          status: "approved",
          source: "admin",
          reviewed_by: ADMIN(1),
          reviewed: true,
          music_track_id: published.id,
        });
        expect(published).toMatchObject({
          is_active: true,
          in_playlist: false,
          sort_order: 3,
          pending_media_id: null,
          created_by: ADMIN(1),
        });
        expect(newFiles()).toEqual([
          `${media}/a.webp`,
          `${media}/b.webp`,
          `${music}/baru.mp3`,
        ]);
        expect(revalidateTag).toHaveBeenCalledTimes(1);
      });

      it("bila Storage gagal membuka berkasnya, Pin admin tetap aman di antrean", async () => {
        storage.outage((bucket) => bucket === media);
        expect(await createPin(newPin({ adminId: ADMIN(1) }))).toEqual({
          ok: true,
          data: { approved: false },
        });
        expect(await pin(await pinTitled("Pin Baru"))).toMatchObject({
          status: "pending",
          source: "admin",
        });
        expect(storage.files()).toContain(`${mediaInbox}/a.webp`);
      });

      it("satu tiket hanya untuk satu Pin, dan berkas yang sudah dipakai tidak ikut terhapus", async () => {
        await createPin(newPin({ files: [photo("a.webp"), photo("b.webp")] }));
        const before = await pinCount();
        const used = { ok: false, error: "Tiket unggahan ini sudah digunakan.", status: 409 };
        expect(await createPin(newPin())).toEqual(used);
        expect(await createPin(newPin({ files: [photo("b.webp")] }))).toEqual(used);
        storage.put(mediaInbox, "c.webp");
        expect(await createPin(newPin({ files: [photo("c.webp"), photo("a.webp")] }))).toEqual(used);
        expect(await pinCount()).toBe(before);
        expect(newFiles()).toEqual([
          `${mediaInbox}/a.webp`,
          `${mediaInbox}/b.webp`,
          `${musicInbox}/baru.mp3`,
        ]);
      });

      it("dua kiriman bersamaan dengan tiket yang sama: hanya satu yang tersimpan", async () => {
        const results = await Promise.all([createPin(newPin()), createPin(newPin())]);
        expect(results.filter((result) => result.ok)).toHaveLength(1);
        expect(storage.files()).toContain(`${mediaInbox}/a.webp`);
      });

      it("gagal di langkah terakhir tidak meninggalkan apa pun, dan berkasnya masih bisa dikirim lagi", async () => {
        const before = await pinCount();
        const input = newPin({
          files: [photo("a.webp"), photo("b.webp")],
          memberIds: [MEMBER(1)],
          music: { ...song("baru.mp3"), startSeconds: 0 },
        });
        await breakTable("member_mentions");
        expect(await createPin(input)).toEqual({
          ok: false,
          error: "Gagal menyimpan data media.",
          status: 500,
        });
        expect(await pinCount()).toBe(before);
        expect(await track("title = 'Lagu Baru'")).toBeUndefined();
        expect(await query("select 1 from public.media_slides where url like '%b.webp'")).toEqual([]);
        expect(newFiles()).toEqual([
          `${mediaInbox}/a.webp`,
          `${mediaInbox}/b.webp`,
          `${musicInbox}/baru.mp3`,
        ]);

        await query("drop function public.sengaja_gagal() cascade");
        expect((await createPin(input)).ok).toBe(true);
      });
    });

    describe("menyetujui Pin", () => {
      const APPROVED = [
        `${mediaInbox}/8.jpg`,
        `${media}/7.mp4`,
        `${media}/7b.jpg`,
        `${music}/kiriman.mp3`,
      ].sort();
      const siteFiles = () =>
        storage.files().filter((path) => !/\/(?:a\.webp|b\.webp|baru\.mp3)$/.test(path));

      it("membuka semua berkasnya dan memasukkan lagunya ke urutan akhir pustaka", async () => {
        expect(await approvePin(PIN(7), ADMIN(2))).toEqual({ ok: true, data: undefined });
        expect(await pin(PIN(7))).toMatchObject({
          status: "approved",
          reviewed_by: ADMIN(2),
          reviewed: true,
          music_track_id: TRACK(4),
          music_start_seconds: 5,
        });
        expect(await track(`id = '${TRACK(4)}'`)).toMatchObject({
          is_active: true,
          in_playlist: false,
          sort_order: 3,
          pending_media_id: null,
        });
        expect(siteFiles()).toEqual(APPROVED);
      });

      it("lagu kiriman yang berkasnya sudah ada di pustaka digantikan lagu pustaka", async () => {
        await query("update public.music_tracks set content_hash = repeat('a', 64) where id = $1", [
          TRACK(4),
        ]);
        expect((await approvePin(PIN(7), ADMIN(2))).ok).toBe(true);
        expect(await pin(PIN(7))).toMatchObject({
          music_track_id: TRACK(1),
          music_start_seconds: 5,
        });
        expect(await track(`id = '${TRACK(4)}'`)).toBeUndefined();
        expect(siteFiles()).toEqual(APPROVED.filter((path) => !path.includes("kiriman")));
        expect(revalidateTag).not.toHaveBeenCalled();
      });

      it("bila satu berkas gagal dibuka, semuanya kembali privat", async () => {
        storage.outage((bucket) => bucket === music);
        expect(await approvePin(PIN(7), ADMIN(2))).toEqual({
          ok: false,
          error: "File media tidak dapat dipublikasikan. Coba lagi.",
          status: 409,
        });
        expect(await pin(PIN(7))).toMatchObject({ status: "pending" });
        expect(siteFiles()).toEqual(filesBefore);
      });

      it("bila penyimpanannya gagal, berkas dan lagunya kembali privat", async () => {
        await breakTable("music_tracks");
        expect(await approvePin(PIN(7), ADMIN(2))).toEqual({
          ok: false,
          error: "Gagal menyetujui media.",
          status: 500,
        });
        expect(await pin(PIN(7))).toMatchObject({ status: "pending" });
        expect(siteFiles()).toEqual(filesBefore);
      });

      it("klik ganda tetap berhasil dan peninjau pertamanya yang tercatat", async () => {
        const results = await Promise.all([
          approvePin(PIN(7), ADMIN(1)),
          approvePin(PIN(7), ADMIN(1)),
        ]);
        expect(results.every((result) => result.ok)).toBe(true);
        expect((await approvePin(PIN(7), ADMIN(2))).ok).toBe(true);
        expect(await pin(PIN(7))).toMatchObject({ status: "approved", reviewed_by: ADMIN(1) });
        expect(siteFiles()).toEqual(APPROVED);
      });

      it("bila admin lain menolaknya di tengah jalan, keputusan itu yang berlaku", async () => {
        storage.interrupt(async () => {
          await query("update public.media set status = 'rejected' where id = $1", [PIN(7)]);
        });
        expect(await approvePin(PIN(7), ADMIN(2))).toMatchObject({
          ok: false,
          error: "Media sudah berubah di sesi lain. Muat ulang sebelum menyimpan lagi.",
        });
        expect(await pin(PIN(7))).toMatchObject({ status: "rejected" });
        expect(siteFiles()).toEqual(filesBefore);
      });

      it("bila Pin-nya dihapus di tengah jalan, berkasnya tidak tertinggal di bucket publik", async () => {
        // Admin lain sudah selesai membersihkan berkasnya sebelum sempat dipindahkan ke sini.
        storage.interrupt(async () => {
          await query("delete from public.media where id = $1", [PIN(7)]);
        });
        expect(await approvePin(PIN(7), ADMIN(2))).toMatchObject({ ok: false, status: 404 });
        expect(siteFiles()).toEqual([`${mediaInbox}/8.jpg`]);
      });

      it("Pin yang tidak ada dilaporkan", async () => {
        expect(await approvePin(PIN(99), ADMIN(2))).toMatchObject({ ok: false, status: 404 });
      });
    });

    describe("menolak Pin", () => {
      it("menarik berkasnya, tetapi lagu yang sudah masuk pustaka tetap ada", async () => {
        await approvePin(PIN(7), ADMIN(1));
        await query("update public.media set is_pinned = true where id = $1", [PIN(7)]);
        expect((await rejectPin(PIN(7), ADMIN(2))).ok).toBe(true);
        expect(await pin(PIN(7))).toMatchObject({
          status: "rejected",
          is_pinned: false,
          reviewed_by: ADMIN(2),
          music_track_id: TRACK(4),
        });
        expect(await track(`id = '${TRACK(4)}'`)).toMatchObject({ is_active: true });
        expect(storage.files()).toEqual(
          expect.arrayContaining([
            `${mediaInbox}/7.mp4`,
            `${mediaInbox}/7b.jpg`,
            `${music}/kiriman.mp3`,
          ]),
        );
      });

      it("kiriman yang ditolak masih bisa disetujui kemudian, lengkap dengan lagunya", async () => {
        await rejectPin(PIN(7), ADMIN(1));
        expect(await track(`id = '${TRACK(4)}'`)).toMatchObject({ pending_media_id: PIN(7) });
        expect((await approvePin(PIN(7), ADMIN(1))).ok).toBe(true);
        expect(await track(`id = '${TRACK(4)}'`)).toMatchObject({ is_active: true });
      });

      it("bila disetujui lagi selagi berkasnya ditarik, berkasnya mengikuti status terakhir", async () => {
        await approvePin(PIN(7), ADMIN(1));
        storage.interrupt(async () => {
          await query("update public.media set status = 'approved' where id = $1", [PIN(7)]);
        });
        await rejectPin(PIN(7), ADMIN(2));
        expect(storage.files()).toEqual(
          expect.arrayContaining([`${media}/7.mp4`, `${media}/7b.jpg`]),
        );
      });

      it("sekaligus memblokir IP pengunggahnya, atau tidak keduanya", async () => {
        await query("delete from public.banned_ips");
        expect((await rejectPin(PIN(7), ADMIN(1), { blockUploader: true })).ok).toBe(true);
        expect(await query("select ip_address, reason, created_by from public.banned_ips")).toEqual([
          {
            ip_address: "203.0.113.7",
            reason: "Diblokir dari moderasi media",
            created_by: ADMIN(1),
          },
        ]);
        expect(await pin(PIN(7))).toMatchObject({ status: "rejected" });

        expect(await rejectPin(PIN(1), ADMIN(1), { blockUploader: true })).toEqual({
          ok: false,
          error: "IP pengunggah tidak tersedia.",
          status: 409,
        });
        expect(await pin(PIN(1))).toMatchObject({ status: "approved" });
      });

      it("Pin yang sudah ditolak pun pengunggahnya masih bisa diblokir", async () => {
        await query("update public.media set ip_address = '203.0.113.8' where id = $1", [PIN(8)]);
        expect((await rejectPin(PIN(8), ADMIN(1), { blockUploader: true })).ok).toBe(true);
        expect(
          await query("select 1 from public.banned_ips where ip_address = '203.0.113.8'"),
        ).toHaveLength(1);
      });
    });

    describe("menghapus Pin", () => {
      it("menghapus isinya, lagu kirimannya, dan semua berkasnya", async () => {
        expect((await removePin(PIN(7))).ok).toBe(true);
        expect(await pin(PIN(7))).toBeUndefined();
        expect(await track(`id = '${TRACK(4)}'`)).toBeUndefined();
        for (const table of ["media_slides", "comments", "content_reactions", "member_mentions"]) {
          expect(
            await query(`select 1 from public.${table} where media_id = $1`, [PIN(7)]),
          ).toEqual([]);
        }
        expect(storage.files().filter((path) => /7|kiriman/.test(path))).toEqual([]);
        expect(await removePin(PIN(7))).toMatchObject({ ok: false, status: 404 });
      });

      it("lagu pustaka yang dipakainya tidak ikut terhapus", async () => {
        await removePin(PIN(1));
        expect(await track(`id = '${TRACK(1)}'`)).toMatchObject({ is_active: true });
      });

      it("bila gagal, baris dan berkasnya utuh", async () => {
        await breakTable("music_tracks");
        expect(await removePin(PIN(7))).toMatchObject({ ok: false, status: 500 });
        expect(await pin(PIN(7))).toMatchObject({ status: "pending" });
        expect(storage.files()).toEqual(expect.arrayContaining(filesBefore));
      });
    });

    describe("mengedit postingan", () => {
      const seven = [stored("media", "7.mp4"), stored("media", "7b.jpg")];
      const details: PinEdit["details"] = {
        title: "Judul Baru",
        caption: "Keterangan",
        category: "Kemah",
        uploader_name: null,
        allow_comments: false,
        album_id: ALBUM(2),
        is_pinned: true,
        created_at: null,
      };
      const edit = (over: Partial<Parameters<typeof savePin>[1]> = {}) => ({
        expected: seven,
        files: null,
        details,
        memberIds: null,
        music: null,
        ...over,
      });

      it("hanya detailnya: berkas, tag, musik, dan tanggalnya tidak berubah", async () => {
        const [{ before }] = await query<{ before: Date }>(
          "select created_at as before from public.media where id = $1",
          [PIN(7)],
        );
        expect(await savePin(PIN(7), edit())).toEqual({ ok: true, data: undefined });
        expect(await pin(PIN(7))).toMatchObject({
          title: "Judul Baru",
          album_id: ALBUM(2),
          status: "pending",
          // Hanya Pin yang tayang yang bisa disorot.
          is_pinned: false,
          music_track_id: TRACK(4),
          music_start_seconds: 5,
        });
        expect(await slides(PIN(7))).toEqual([seven[1]]);
        expect(await tags(PIN(7))).toEqual([MEMBER(1)]);
        expect(await query("select created_at as before from public.media where id = $1", [PIN(7)]))
          .toEqual([{ before }]);
      });

      it("tanggal momen dan sorotan tersimpan pada Pin yang tayang", async () => {
        const createdAt = "2024-05-06T07:08:00.000Z";
        await savePin(PIN(4), {
          ...edit({ expected: ["https://contoh.id/4.jpg"] }),
          details: { ...details, created_at: createdAt },
        });
        expect(
          await query("select created_at, is_pinned from public.media where id = $1", [PIN(4)]),
        ).toEqual([{ created_at: new Date(createdAt), is_pinned: true }]);
      });

      it("urutan ditukar, satu ditambah, satu dibuang beserta berkasnya", async () => {
        const saved = await savePin(PIN(7), edit({ files: [seven[1], photo("a.webp")] }));
        expect(saved.ok).toBe(true);
        expect(await pin(PIN(7))).toMatchObject({ url: seven[1] });
        expect(await slides(PIN(7))).toEqual([stored("media", "a.webp")]);
        expect(storage.files()).not.toContain(`${mediaInbox}/7.mp4`);
        expect(storage.files()).toContain(`${mediaInbox}/a.webp`);

        // Sampul dan slide bertukar tempat tanpa dianggap berkas ganda.
        const order = [stored("media", "a.webp"), seven[1]];
        expect((await savePin(PIN(7), edit({ expected: order.toReversed(), files: order }))).ok).toBe(
          true,
        );
        expect(await pin(PIN(7))).toMatchObject({ url: order[0] });
        expect(await slides(PIN(7))).toEqual([order[1]]);
      });

      it("urutan banyak slide terjaga, dan pertukarannya terbaca sebagai perubahan", async () => {
        storage.put(mediaInbox, "c.webp");
        const files = [seven[0], photo("c.webp"), photo("a.webp"), photo("b.webp")];
        await savePin(PIN(7), edit({ files }));
        const urls = ["7.mp4", "c.webp", "a.webp", "b.webp"].map((path) => stored("media", path));
        expect(await slides(PIN(7))).toEqual(urls.slice(1));
        expect((await savePin(PIN(7), edit({ expected: urls }))).ok).toBe(true);
        const swapped = [urls[0], urls[2], urls[1], urls[3]];
        expect(await savePin(PIN(7), edit({ expected: swapped }))).toMatchObject({ status: 409 });
      });

      it("berkas baru mengikuti status Pin-nya", async () => {
        await approvePin(PIN(7), ADMIN(1));
        expect((await savePin(PIN(7), edit({ files: [...seven, photo("a.webp")] }))).ok).toBe(true);
        expect(storage.files()).toContain(`${media}/a.webp`);
      });

      it("susunan yang sudah berubah di sesi lain tidak ditimpa", async () => {
        const files = [photo("a.webp")];
        const stale = {
          ok: false,
          error: "Media sudah berubah di sesi lain. Muat ulang sebelum menyimpan lagi.",
          status: 409,
        };
        expect(await savePin(PIN(7), edit({ expected: [seven[0]], files }))).toEqual(stale);
        storage.put(mediaInbox, "a.webp");
        expect(await savePin(PIN(7), edit({ expected: seven.toReversed(), files }))).toEqual(stale);
        expect(await pin(PIN(7))).toMatchObject({ title: "Kemah Menunggu", url: seven[0] });
        expect(await slides(PIN(7))).toEqual([seven[1]]);
        expect(storage.files()).not.toContain(`${mediaInbox}/a.webp`);
      });

      it("Pin yang ditolak selagi berkas barunya dibuka tidak ikut tersimpan", async () => {
        await approvePin(PIN(7), ADMIN(1));
        storage.interrupt(async () => {
          await query("update public.media set status = 'rejected' where id = $1", [PIN(7)]);
        });
        expect(await savePin(PIN(7), edit({ files: [...seven, photo("a.webp")] }))).toMatchObject({
          ok: false,
          status: 409,
        });
        expect(storage.files().filter((path) => path.endsWith("a.webp"))).toEqual([]);
      });

      it("susunan yang tidak masuk akal ditolak", async () => {
        const invalid = {
          ok: false,
          error: "Susunan media tidak valid. Muat ulang lalu coba lagi.",
          status: 400,
        };
        expect(await savePin(PIN(7), edit({ files: [stored("media", "8.jpg")] }))).toEqual(invalid);
        expect(await savePin(PIN(7), edit({ files: [seven[0], seven[0]] }))).toEqual(invalid);
        expect(await slides(PIN(7))).toEqual([seven[1]]);
      });

      it("tiket yang sudah dipakai tidak membuka atau menghapus berkas Pin lain", async () => {
        await approvePin(PIN(7), ADMIN(1));
        const files = [...seven, photo("8.jpg")];
        expect(await savePin(PIN(7), edit({ files }))).toEqual({
          ok: false,
          error: "Tiket unggahan ini sudah digunakan.",
          status: 409,
        });
        expect(storage.files()).toContain(`${mediaInbox}/8.jpg`);
      });

      it("tag diganti hanya bila dikirim", async () => {
        await savePin(PIN(7), edit({ memberIds: [MEMBER(3), MEMBER(2)] }));
        expect(await tags(PIN(7))).toEqual([MEMBER(2), MEMBER(3)]);
        await savePin(PIN(7), edit({ memberIds: [] }));
        expect(await tags(PIN(7))).toEqual([]);
      });

      it("tag yang tetap tidak ditulis ulang, jadi tanggalnya bertahan", async () => {
        const mention = () =>
          query("select id, created_at from public.member_mentions where media_id = $1 and member_id = $2", [
            PIN(7),
            MEMBER(1),
          ]);
        const before = await mention();
        await savePin(PIN(7), edit({ memberIds: [MEMBER(1), MEMBER(2)] }));
        expect(await mention()).toEqual(before);
      });

      it("memilih ulang lagu kirimannya sendiri hanya menggeser titik mulainya", async () => {
        await savePin(PIN(7), edit({ music: { trackId: TRACK(4), startSeconds: 9 } }));
        expect(await pin(PIN(7))).toMatchObject({
          music_track_id: TRACK(4),
          music_start_seconds: 9,
        });
        expect(storage.files()).toContain(`${musicInbox}/kiriman.mp3`);
      });

      it("mengganti atau melepas musik membuang lagu kirimannya", async () => {
        await savePin(PIN(7), edit({ music: { trackId: TRACK(2), startSeconds: 4 } }));
        expect(await pin(PIN(7))).toMatchObject({
          music_track_id: TRACK(2),
          music_start_seconds: 4,
        });
        expect(await track(`id = '${TRACK(4)}'`)).toBeUndefined();
        expect(storage.files()).not.toContain(`${musicInbox}/kiriman.mp3`);
        await savePin(PIN(7), edit({ music: { trackId: null, startSeconds: 4 } }));
        expect(await pin(PIN(7))).toMatchObject({ music_track_id: null, music_start_seconds: 0 });
      });

      it("lagu yang disembunyikan atau milik Pin lain tidak mengubah musiknya", async () => {
        await savePin(PIN(7), edit({ music: { trackId: TRACK(3), startSeconds: 4 } }));
        expect(await pin(PIN(7))).toMatchObject({ music_track_id: TRACK(4) });
        await savePin(PIN(4), {
          ...edit({ expected: ["https://contoh.id/4.jpg"] }),
          music: { trackId: TRACK(4), startSeconds: 4 },
        });
        expect(await pin(PIN(4))).toMatchObject({ music_track_id: null });
      });

      it("album yang sudah dihapus dan Pin yang tidak ada dilaporkan jelas", async () => {
        expect(
          await savePin(PIN(7), edit({ details: { ...details, album_id: ALBUM(99) } })),
        ).toEqual({
          ok: false,
          error: "Album tidak ditemukan. Muat ulang lalu pilih lagi.",
          status: 404,
        });
        expect(await savePin(PIN(99), edit())).toEqual({
          ok: false,
          error: "Postingan tidak ditemukan.",
          status: 404,
        });
      });

      it("gagal di langkah terakhir membatalkan semuanya dan menyimpan unggahannya untuk diulang", async () => {
        await approvePin(PIN(7), ADMIN(1));
        await breakTable("member_mentions");
        const input = edit({ files: [photo("a.webp")], memberIds: [MEMBER(2)] });
        expect(await savePin(PIN(7), input)).toEqual({
          ok: false,
          error: "Gagal menyimpan postingan.",
          status: 500,
        });
        expect(await pin(PIN(7))).toMatchObject({ title: "Kemah Menunggu", url: seven[0] });
        expect(await slides(PIN(7))).toEqual([seven[1]]);
        expect(storage.files()).toEqual(
          expect.arrayContaining([`${mediaInbox}/a.webp`, `${media}/7.mp4`, `${media}/7b.jpg`]),
        );

        await query("drop function public.sengaja_gagal() cascade");
        expect((await savePin(PIN(7), input)).ok).toBe(true);
        expect(storage.files()).toContain(`${media}/a.webp`);
      });
    });

    describe("sorotan dan album", () => {
      it("hanya Pin yang tayang yang bisa disorot", async () => {
        await setPinHighlight(PIN(1), true);
        expect(await pin(PIN(1))).toMatchObject({ is_pinned: true });
        await setPinHighlight(PIN(1), false);
        expect(await pin(PIN(1))).toMatchObject({ is_pinned: false });
        await expect(setPinHighlight(PIN(8), true)).rejects.toThrow(
          "Media harus disetujui sebelum dijadikan sorotan.",
        );
      });

      it("menyebutkan semua album yang isinya berubah", async () => {
        expect(await setPinAlbum(PIN(1), ALBUM(3))).toEqual(["kemah-dua", "kemah"]);
        expect(await setPinAlbum(PIN(1), ALBUM(3))).toEqual([]);
        expect(await setPinAlbum(PIN(1), null)).toEqual(["kemah-dua"]);
        expect(await pin(PIN(1))).toMatchObject({ album_id: null });
        await expect(setPinAlbum(PIN(1), ALBUM(99))).rejects.toThrow("Album tidak ditemukan.");
        await expect(setPinAlbum(PIN(99), ALBUM(1))).rejects.toMatchObject({ status: 404 });
      });

      it("mengenali berkas yang masih dipakai sampul maupun slide", async () => {
        const urls = ["7.mp4", "7b.jpg", "a.webp"].map((path) => stored("media", path));
        expect(await pinFilesInUse(urls)).toEqual(new Set(urls.slice(0, 2)));
        expect(await pinFilesInUse([])).toEqual(new Set());
      });
    });

    describe("pustaka lagu", () => {
      const order = async () =>
        (
          await query<{ id: string }>(
            "select id from public.music_tracks where pending_media_id is null order by sort_order, created_at, id",
          )
        ).map((row) => row.id);

      it("lagu baru masuk di urutan terakhir playlist", async () => {
        await addSong(song("x.mp3"), ADMIN(1));
        expect(await track("title = 'Lagu Baru'")).toMatchObject({
          sort_order: 3,
          is_active: true,
          in_playlist: true,
          created_by: ADMIN(1),
        });
      });

      it("dua lagu yang ditambahkan bersamaan tidak berebut nomor", async () => {
        await Promise.all(["x.mp3", "y.mp3"].map((path) => addSong(song(path), ADMIN(1))));
        expect(
          await query(
            "select sort_order from public.music_tracks where title = 'Lagu Baru' order by sort_order",
          ),
        ).toEqual([{ sort_order: 3 }, { sort_order: 4 }]);
      });

      it("lagu pertama di pustaka kosong bernomor nol", async () => {
        await query("delete from public.music_tracks where pending_media_id is null");
        await addSong(song("x.mp3"), ADMIN(1));
        expect(await track("title = 'Lagu Baru'")).toMatchObject({ sort_order: 0 });
      });

      it("lagu yang disembunyikan tidak dianggap sudah ada di pustaka", async () => {
        await query("update public.music_tracks set content_hash = repeat('b', 64) where id = $1", [
          TRACK(3),
        ]);
        await addSong(song("x.mp3", { contentHash: "b".repeat(64) }), ADMIN(1));
        expect(await track("title = 'Lagu Baru'")).toMatchObject({ is_active: true });
      });

      it("berkas yang sama persis dan tiket yang dipakai ulang ditolak", async () => {
        await expect(
          addSong(song("x.mp3", { contentHash: "a".repeat(64) }), ADMIN(1)),
        ).rejects.toThrow("Berkas ini sudah ada di pustaka sebagai “Senja”.");
        await expect(addSong(song("a"), ADMIN(1))).rejects.toThrow(
          "Tiket unggahan audio ini sudah digunakan.",
        );
      });

      it("judul dan sakelarnya bisa diubah, kecuali lagu yang masih menunggu", async () => {
        await renameSong(TRACK(1), "Fajar", null);
        await toggleSong(TRACK(1), "in_playlist");
        await toggleSong(TRACK(3), "is_active");
        expect(
          await query("select title, artist from public.music_tracks where id = $1", [TRACK(1)]),
        ).toEqual([{ title: "Fajar", artist: null }]);
        expect(await track(`id = '${TRACK(1)}'`)).toMatchObject({
          is_active: true,
          in_playlist: false,
        });
        expect(await track(`id = '${TRACK(3)}'`)).toMatchObject({
          is_active: true,
          in_playlist: true,
        });
        const missing = "Lagu tidak ditemukan. Muat ulang halaman.";
        await expect(renameSong(TRACK(4), "Curi", null)).rejects.toThrow(missing);
        await expect(toggleSong(TRACK(4), "is_active")).rejects.toThrow(missing);
        await expect(deleteSong(TRACK(4))).rejects.toThrow(missing);
      });

      it("urutannya digeser satu tempat dan berhenti di ujung", async () => {
        expect(await order()).toEqual([TRACK(3), TRACK(2), TRACK(1)]);
        await moveSong(TRACK(1), -1);
        expect(await order()).toEqual([TRACK(3), TRACK(1), TRACK(2)]);
        await moveSong(TRACK(1), -1);
        await moveSong(TRACK(1), -1);
        expect(await order()).toEqual([TRACK(1), TRACK(3), TRACK(2)]);
        await moveSong(TRACK(2), 1);
        expect(await order()).toEqual([TRACK(1), TRACK(3), TRACK(2)]);
        expect(await track(`id = '${TRACK(2)}'`)).toMatchObject({ sort_order: 2 });
        await expect(moveSong(TRACK(4), 1)).rejects.toMatchObject({ status: 404 });
      });

      it("nomor yang kembar dirapikan saat digeser", async () => {
        await query("update public.music_tracks set sort_order = 5 where pending_media_id is null");
        const before = await order();
        await moveSong(before[2], -1);
        expect(await order()).toEqual([before[0], before[2], before[1]]);
        expect(
          await query(
            "select sort_order from public.music_tracks where pending_media_id is null order by 1",
          ),
        ).toEqual([{ sort_order: 0 }, { sort_order: 1 }, { sort_order: 2 }]);
      });

      it("menghapus lagu hanya melepas musik dari Pin yang memakainya", async () => {
        expect(await deleteSong(TRACK(1))).toBe("a");
        expect(await pin(PIN(1))).toMatchObject({ status: "approved", music_track_id: null });
        expect(await songFilesInUse(["a", "b", "kiriman.mp3", "x"])).toEqual(
          new Set(["b", "kiriman.mp3"]),
        );
        expect(await songFilesInUse([])).toEqual(new Set());
      });
    });
  });
}
