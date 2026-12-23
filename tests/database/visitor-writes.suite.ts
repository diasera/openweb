import { describe, expect, it } from "vitest";
import { addComment, banCommentAuthor, deleteComment } from "@/lib/store/comments";
import { Rejected } from "@/lib/store/job";
import { type Quota, takePublicQuota, takeQuotas } from "@/lib/store/limits";
import {
  addMessage,
  banMessageSender,
  deleteMessage,
  likeMessage,
  markAllMessagesRead,
  setMessagePinned,
  setMessageRead,
} from "@/lib/store/messages";
import { getPushDevices, removePushDevices, savePushDevice } from "@/lib/store/push";
import { toggleReaction } from "@/lib/store/reactions";
import { setVisitorBlocked, unblockIp } from "@/lib/store/senders";
import { deleteVisitor, recordVisit, setBell } from "@/lib/store/visitors";
import type { Sender } from "@/lib/utils/request";
import { ADMIN, id, PIN, POST, type Site, TRACK } from "./site";

const SENDER: Sender = {
  ip: "203.0.113.50",
  userAgent: "Peramban Uji",
  device: { browser: "Uji", os: "Linux", type: "desktop" },
};
const NO_SENDER: Sender = { ip: null, userAgent: null, device: null };
const quota = (over: Partial<Quota> = {}): Quota => ({
  scope: "uji",
  keyHash: "kunci-a",
  limit: 2,
  windowSeconds: 60,
  ...over,
});
const rejected = (message: string, status: number) => {
  const error = new Rejected(message, status);
  return expect.objectContaining({ name: error.name, message, status });
};

export function describeVisitorWrites({ query, breakTable }: Site) {
  describe("kuota", () => {
    it("mengizinkan sampai batasnya, lalu menyebutkan lama tunggunya", async () => {
      expect(await takeQuotas([quota()])).toBe(0);
      expect(await takeQuotas([quota()])).toBe(0);
      const wait = await takeQuotas([quota()]);
      expect(wait).toBeGreaterThan(50);
      expect(wait).toBeLessThanOrEqual(60);
      expect(await takeQuotas([quota({ keyHash: "kunci-b" })])).toBe(0);
    });

    it("dihitung lagi dari awal setelah jendelanya lewat", async () => {
      for (let use = 0; use < 3; use += 1) await takeQuotas([quota()]);
      await query("update public.rate_limits set reset_at = now() - interval '1 second'");
      expect(await takeQuotas([quota()])).toBe(0);
      expect(await query("select request_count from public.rate_limits")).toEqual([
        { request_count: 1 },
      ]);
    });

    it("beberapa kuota sekaligus ditolak bila salah satunya habis", async () => {
      const tight = quota({ scope: "ketat", limit: 1, windowSeconds: 600 });
      expect(await takeQuotas([quota(), tight])).toBe(0);
      expect(await takeQuotas([quota(), tight])).toBeGreaterThan(500);
    });

    it("permintaan yang datang berbarengan semuanya terhitung", async () => {
      const waits = await Promise.all(
        Array.from({ length: 6 }, () => takeQuotas([quota({ limit: 4 })])),
      );
      expect(waits.filter((wait) => wait === 0)).toHaveLength(4);
    });

    it("gerbang publik sekaligus memeriksa blokir IP", async () => {
      const gate = (ip: string | null) => takePublicQuota(quota({ limit: 9 }), ip);
      expect(await gate("198.51.100.1")).toEqual({ wait: 0, blocked: true });
      expect(await gate("198.51.100.2")).toEqual({ wait: 0, blocked: false });
      expect(await gate(null)).toEqual({ wait: 0, blocked: false });
      expect(await takePublicQuota(quota({ limit: 3 }), null)).toMatchObject({
        wait: expect.any(Number),
        blocked: false,
      });
      expect(await query("select request_count from public.rate_limits")).toEqual([
        { request_count: 4 },
      ]);
    });
  });

  describe("kunjungan", () => {
    const visit = (visitorId: string, sender = SENDER, limit = 9) =>
      recordVisit({ visitorId, ...sender }, [
        quota({ scope: "pengunjung", keyHash: visitorId, limit }),
        quota({ scope: "jaringan", limit: 9 }),
      ]);
    const visitor = async (visitorId: string) =>
      (
        await query<Record<string, unknown>>(
          "select visit_count, ip_address, user_agent, device ->> 'os' as os, notifications_enabled from public.visitors where visitor_id = $1",
          [visitorId],
        )
      )[0];

    it("mencatat pengunjung baru dan menambah hitungan yang kembali", async () => {
      await visit("baru");
      await visit("baru");
      expect(await visitor("baru")).toEqual({
        visit_count: 2,
        ip_address: SENDER.ip,
        user_agent: SENDER.userAgent,
        os: "Linux",
        notifications_enabled: false,
      });
    });

    it("menyimpan peramban yang terakhir dipakai", async () => {
      await visit("pengunjung-a");
      expect(await visitor("pengunjung-a")).toMatchObject({
        ip_address: SENDER.ip,
        user_agent: SENDER.userAgent,
        os: "Linux",
      });
    });

    it("keterangan yang tidak terbaca tidak menghapus yang sudah ada", async () => {
      await visit("pengunjung-a", NO_SENDER);
      expect(await visitor("pengunjung-a")).toMatchObject({
        visit_count: 5,
        ip_address: "203.0.113.7",
        os: "Linux",
        notifications_enabled: true,
      });
    });

    it("pengunjung yang kuotanya habis tidak memakai jatah jaringannya", async () => {
      await visit("baru", SENDER, 1);
      await visit("baru", SENDER, 1);
      expect(await visitor("baru")).toMatchObject({ visit_count: 1 });
      expect(
        await query("select request_count from public.rate_limits where scope = 'jaringan'"),
      ).toEqual([{ request_count: 1 }]);
    });
  });

  describe("lonceng dan perangkat push", () => {
    const device = (n: number) => ({
      endpoint: `https://push.contoh.id/baru-${n}`,
      p256dh: `kunci-${n}`,
      auth: `rahasia-${n}`,
    });
    const endpoints = async (visitorId: string) =>
      (
        await query<{ endpoint: string }>(
          "select endpoint from public.push_subscriptions where visitor_id = $1 order by endpoint",
          [visitorId],
        )
      ).map((row) => row.endpoint);
    const bell = async (visitorId: string) =>
      (
        await query<{ on: boolean }>(
          'select notifications_enabled as "on" from public.visitors where visitor_id = $1',
          [visitorId],
        )
      )[0]?.on;

    it("lonceng bisa dinyalakan tanpa pernah tercatat berkunjung", async () => {
      await setBell({ visitorId: "baru", ...SENDER }, true);
      expect(await bell("baru")).toBe(true);
    });

    it("mematikan lonceng sekaligus melepas perangkatnya", async () => {
      await setBell({ visitorId: "pengunjung-a", ...SENDER }, false);
      expect(await bell("pengunjung-a")).toBe(false);
      expect(await endpoints("pengunjung-a")).toEqual([]);
      expect(await endpoints("pengunjung-c")).toHaveLength(1);
    });

    it("bila perangkatnya gagal dilepas, loncengnya tetap menyala", async () => {
      await breakTable("push_subscriptions");
      await expect(setBell({ visitorId: "pengunjung-a", ...SENDER }, false)).rejects.toThrow();
      expect(await bell("pengunjung-a")).toBe(true);
    });

    it("alamat yang sama diikat ulang ke pengunjungnya yang sekarang", async () => {
      await savePushDevice("lama", device(1), null);
      await savePushDevice("baru", { ...device(1), auth: "ganti" }, "Peramban");
      expect(await endpoints("lama")).toEqual([]);
      expect(
        await query("select auth, user_agent from public.push_subscriptions where visitor_id = 'baru'"),
      ).toEqual([{ auth: "ganti", user_agent: "Peramban" }]);
    });

    it("menyimpan lima perangkat terbaru, dan tidak pernah melepas yang baru didaftarkan", async () => {
      for (let n = 1; n <= 5; n += 1) {
        await savePushDevice("baru", device(n), null);
        await query(
          "update public.push_subscriptions set created_at = now() - make_interval(days => 10 - $1) where endpoint = $2",
          [n, device(n).endpoint],
        );
      }
      // Perangkat terlama mendaftar lagi: tanggalnya tetap yang paling tua.
      await savePushDevice("baru", device(1), null);
      await savePushDevice("baru", device(6), null);
      expect(await endpoints("baru")).toEqual([2, 3, 4, 5, 6].map((n) => device(n).endpoint));
      await savePushDevice("baru", device(2), null);
      expect(await endpoints("baru")).toHaveLength(5);
    });

    it("memberi semua perangkat untuk pengiriman dan melepas yang sudah mati", async () => {
      const devices = await getPushDevices();
      expect(devices).toHaveLength(2);
      expect(devices[0]).toEqual({
        endpoint: expect.any(String),
        p256dh: "kunci",
        auth: "rahasia",
      });
      await removePushDevices([]);
      await removePushDevices(["https://push.contoh.id/1", "https://tidak.ada"]);
      expect((await getPushDevices()).map((row) => row.endpoint)).toEqual([
        "https://push.contoh.id/2",
      ]);
    });

    it("menghapus pengunjung beserta perangkatnya", async () => {
      await deleteVisitor(id(8, 11));
      expect(await bell("pengunjung-a")).toBeUndefined();
      expect(await endpoints("pengunjung-a")).toEqual([]);
      await expect(deleteVisitor(id(8, 11))).rejects.toMatchObject({ status: 404 });
    });
  });

  describe("komentar", () => {
    const comment = (mediaId: string, authorName: string | null = "Tamu") =>
      addComment({ mediaId, content: "Bagus 'sekali'", authorName }, SENDER);
    const count = async () =>
      (await query<{ n: number }>("select count(*)::int as n from public.comments"))[0].n;

    it("menyimpan komentar beserta pengirimnya, dan mengembalikan yang boleh dilihat umum", async () => {
      const added = await comment(PIN(1));
      expect(added).toEqual({
        id: expect.any(String),
        author_name: "Tamu",
        content: "Bagus 'sekali'",
        created_at: expect.any(String),
      });
      expect(
        await query(
          "select media_id, ip_address, user_agent, device ->> 'browser' as browser from public.comments where id = $1",
          [added.id],
        ),
      ).toEqual([
        { media_id: PIN(1), ip_address: SENDER.ip, user_agent: SENDER.userAgent, browser: "Uji" },
      ]);
    });

    it("menerima komentar tanpa nama dan tanpa keterangan pengirim", async () => {
      const added = await addComment(
        { mediaId: PIN(1), content: "Halo", authorName: null },
        NO_SENDER,
      );
      expect(added.author_name).toBeNull();
      expect(
        await query("select ip_address, user_agent, device from public.comments where id = $1", [
          added.id,
        ]),
      ).toEqual([{ ip_address: null, user_agent: null, device: null }]);
    });

    it("menolak Pin yang belum tayang, tidak ada, atau menutup komentarnya", async () => {
      const before = await count();
      const missing = rejected("Media tidak ditemukan", 404);
      await expect(comment(PIN(7))).rejects.toEqual(missing);
      await expect(comment(PIN(8))).rejects.toEqual(missing);
      await expect(comment(PIN(99))).rejects.toEqual(missing);
      await query("update public.media set allow_comments = false where id = $1", [PIN(1)]);
      await expect(comment(PIN(1))).rejects.toEqual(
        rejected("Komentar dinonaktifkan untuk media ini", 403),
      );
      expect(await count()).toBe(before);
    });

    it("menghapus satu komentar dan menyebutkan Pin tempatnya", async () => {
      const added = await comment(PIN(2));
      expect(await deleteComment(added.id)).toBe(PIN(2));
      await expect(deleteComment(added.id)).rejects.toMatchObject({ status: 404 });
    });

    it("memblokir penulis sekaligus menghapus semua komentarnya", async () => {
      const mine = await comment(PIN(2));
      await comment(PIN(3));
      expect((await banCommentAuthor(mine.id, ADMIN(1))).sort()).toEqual([PIN(2), PIN(3)]);
      expect(
        await query("select reason, created_by from public.banned_ips where ip_address = $1", [
          SENDER.ip,
        ]),
      ).toEqual([{ reason: "Diblokir dari moderasi komentar", created_by: ADMIN(1) }]);
      expect(await count()).toBe(131);
    });

    it("bila komentarnya gagal dihapus, pemblokirannya ikut dibatalkan", async () => {
      const mine = await comment(PIN(2));
      await breakTable("comments");
      await expect(banCommentAuthor(mine.id, ADMIN(1))).rejects.toThrow();
      expect(
        await query("select 1 from public.banned_ips where ip_address = $1", [SENDER.ip]),
      ).toEqual([]);
    });

    it("komentar yang IP-nya sudah dianonimkan tidak bisa diblokir", async () => {
      const mine = await addComment(
        { mediaId: PIN(2), content: "Lama", authorName: null },
        NO_SENDER,
      );
      await expect(banCommentAuthor(mine.id, ADMIN(1))).rejects.toEqual(
        rejected("IP penulis tidak tersedia.", 409),
      );
    });
  });

  describe("pesan", () => {
    const [pinned, latest, yesterday] = [1, 2, 3].map((n) => id(9, n));
    const message = async (messageId: string) =>
      (
        await query<Record<string, unknown>>(
          "select likes, is_pinned, is_read from public.messages where id = $1",
          [messageId],
        )
      )[0];

    it("menyimpan pesan beserta pengirimnya", async () => {
      await addMessage("Halo semua", null, SENDER);
      expect(
        await query(
          "select content, ip_address, is_read, is_pinned, likes from public.messages where content = 'Halo semua'",
        ),
      ).toEqual([
        { content: "Halo semua", ip_address: SENDER.ip, is_read: false, is_pinned: false, likes: 0 },
      ]);
    });

    it("lagu yang dilampirkan harus masih terbuka", async () => {
      await addMessage("Dengan lagu", TRACK(1), SENDER);
      const closed = rejected("Lagu yang dipilih sudah tidak aktif.", 400);
      await expect(addMessage("Tersembunyi", TRACK(3), SENDER)).rejects.toEqual(closed);
      await expect(addMessage("Kiriman", TRACK(4), SENDER)).rejects.toEqual(closed);
      expect(
        await query("select content from public.messages where ip_address = $1", [SENDER.ip]),
      ).toEqual([{ content: "Dengan lagu" }]);
    });

    it("satu suka per pengunjung, walau diketuk berkali-kali bersamaan", async () => {
      const taps = await Promise.all([1, 2, 3].map(() => likeMessage(pinned, "a")));
      expect(taps.filter((tap) => tap.newlyLiked)).toHaveLength(1);
      expect(await likeMessage(pinned, "b")).toEqual({
        likes: 3,
        newlyLiked: true,
        isPinned: true,
      });
      expect(await message(pinned)).toMatchObject({ likes: 3 });
      await expect(likeMessage(id(9, 99), "a")).rejects.toEqual(
        rejected("Pesan tidak ditemukan", 404),
      );
    });

    it("hitungan dan catatan sukanya tersimpan bersama", async () => {
      await breakTable("messages");
      await expect(likeMessage(latest, "a")).rejects.toThrow();
      expect(await query("select 1 from public.message_likes")).toEqual([]);
    });

    it("menyematkan berarti sudah dibaca; melepasnya tidak mengubah status baca", async () => {
      await setMessagePinned(latest, true);
      expect(await message(latest)).toMatchObject({ is_pinned: true, is_read: true });
      await setMessagePinned(latest, false);
      expect(await message(latest)).toMatchObject({ is_pinned: false, is_read: true });
      await setMessageRead(latest, false);
      expect(await message(latest)).toMatchObject({ is_read: false });
    });

    it("menandai semuanya sudah dibaca", async () => {
      await markAllMessagesRead();
      expect(await query("select 1 from public.messages where not is_read")).toEqual([]);
    });

    it("menghapus satu pesan; yang sudah tidak ada dilaporkan", async () => {
      await deleteMessage(yesterday);
      expect(await message(yesterday)).toBeUndefined();
      const missing = expect.objectContaining({ status: 404 });
      await expect(deleteMessage(yesterday)).rejects.toEqual(missing);
      await expect(setMessageRead(yesterday, true)).rejects.toEqual(missing);
      await expect(setMessagePinned(yesterday, true)).rejects.toEqual(missing);
    });

    it("memblokir pengirim sekaligus menghapus semua pesannya", async () => {
      await addMessage("Dari IP yang sama", null, { ...SENDER, ip: "203.0.113.2" });
      await banMessageSender(pinned, ADMIN(2));
      expect(await query("select id from public.messages order by id")).toEqual([
        { id: latest },
        { id: yesterday },
      ]);
      expect(
        await query("select reason from public.banned_ips where ip_address = '203.0.113.2'"),
      ).toEqual([{ reason: "Diblokir dari pesan anonim" }]);
      await expect(banMessageSender(latest, ADMIN(2))).rejects.toEqual(
        rejected("IP pengirim tidak tersedia.", 409),
      );
    });
  });

  describe("reaksi", () => {
    const pin = { kind: "media" as const, id: PIN(1) };

    it("ketukan kedua mencabut reaksinya, tanpa mengganggu jenis lain", async () => {
      expect(await toggleReaction(pin, "c", "heart")).toEqual({
        active: true,
        total: 3,
        slug: null,
      });
      expect(await toggleReaction(pin, "c", "heart")).toMatchObject({ active: false, total: 2 });
      expect(await toggleReaction(pin, "a", "fire")).toMatchObject({ active: true, total: 1 });
      expect(await toggleReaction(pin, "a", "wow")).toMatchObject({ active: false, total: 0 });
    });

    it("artikel menyertakan slug-nya untuk disegarkan", async () => {
      expect(await toggleReaction({ kind: "blog", id: POST(1) }, "b", "clap")).toEqual({
        active: true,
        total: 2,
        slug: "cerita-kemah",
      });
    });

    it("konten yang belum tayang atau tidak ada ditolak", async () => {
      const missing = rejected("Konten tidak ditemukan", 404);
      for (const target of [
        { kind: "media" as const, id: PIN(7) },
        { kind: "media" as const, id: POST(1) },
        { kind: "blog" as const, id: POST(3) },
      ]) {
        await expect(toggleReaction(target, "z", "heart")).rejects.toEqual(missing);
      }
      expect(await query("select 1 from public.content_reactions where visitor_id = 'z'")).toEqual(
        [],
      );
    });
  });

  describe("blokir IP", () => {
    const bans = async () =>
      (
        await query<{ ip: string }>(
          "select ip_address as ip from public.banned_ips order by ip_address",
        )
      ).map((row) => row.ip);

    it("dari menu Pengunjung bisa dipasang dan dilepas", async () => {
      await setVisitorBlocked(id(8, 11), false, ADMIN(2));
      expect(await bans()).toEqual(["198.51.100.1"]);
      await setVisitorBlocked(id(8, 12), true, ADMIN(1));
      await setVisitorBlocked(id(8, 11), true, ADMIN(2));
      expect(await bans()).toEqual(["198.51.100.1", "203.0.113.7"]);
      expect(
        await query("select created_by from public.banned_ips where ip_address = '203.0.113.7'"),
      ).toEqual([{ created_by: ADMIN(2) }]);
    });

    it("pengunjung tanpa IP dan yang sudah dihapus dilaporkan", async () => {
      await expect(setVisitorBlocked(id(8, 13), true, ADMIN(2))).rejects.toEqual(
        rejected("IP pengunjung tidak tersedia.", 409),
      );
      await expect(setVisitorBlocked(id(8, 99), true, ADMIN(2))).rejects.toMatchObject({
        status: 404,
      });
    });

    it("bisa dibuka dari daftarnya", async () => {
      await unblockIp(id(8, 22));
      expect(await bans()).toEqual(["203.0.113.7"]);
      await expect(unblockIp(id(8, 22))).rejects.toMatchObject({ status: 404 });
    });
  });
}
