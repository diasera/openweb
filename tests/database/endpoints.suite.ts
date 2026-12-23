import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as comment } from "@/app/api/comments/route";
import { POST as bell } from "@/app/api/bell/route";
import { POST as articleImage } from "@/app/api/blog-image/route";
import { POST as createPin } from "@/app/api/media/route";
import { POST as track } from "@/app/api/track/route";
import { POST as signUpload } from "@/app/api/uploads/sign/route";
import { deleteEvent } from "@/app/profil/(admin)/agenda/actions";
import { saveMember } from "@/app/profil/(admin)/anggota/actions";
import { approveMedia } from "@/app/profil/(admin)/media/actions";
import { finalizeMusicUpload } from "@/app/profil/(admin)/music/actions";
import { saveUploadKey } from "@/app/profil/(admin)/setting/actions";
import { loginAction, logoutAction, setupOwnerAction } from "@/lib/auth/actions";
import { hashPassword } from "@/lib/auth/password";
import { signSession, verifySession, verifyVisitorToken } from "@/lib/auth/session";
import { DEVICE_COOKIE, SESSION_COOKIE, STORAGE_BUCKETS, VISITOR_COOKIE } from "@/lib/constants";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { signUploadTicket, type UploadTicketPayload } from "@/lib/uploads/ticket";
import { jar, requestHeaders, revalidatePath, settleBackground } from "../mocks/next";
import { UPLOADS_NOT_READY } from "@/lib/storage";
import { SAMPLE_BYTES, sampleFile, SECRET_KEY, storage } from "../mocks/storage";
import { ADMIN, EVENT, MEMBER, PIN, type Site, stored } from "./site";

vi.mock("next/cache", () => import("../mocks/next"));
vi.mock("next/headers", () => import("../mocks/next"));
vi.mock("next/navigation", () => import("../mocks/next"));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (await import("../mocks/next")).after,
}));

const { blog, media, mediaInbox, members, music } = STORAGE_BUCKETS;
const IP = "203.0.113.50";
const BLOCKED_IP = "198.51.100.1";

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://situs.id/api", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": IP, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const answer = async (response: Response) => ({
  status: response.status,
  ...(response.status === 204 ? {} : await response.json()),
});
const form = (fields: Record<string, string | File>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

export function describeEndpoints({ query, breakTable }: Site) {
  describe("endpoint", () => {
    beforeEach(() => {
      vi.stubEnv("TRUSTED_PROXY", "x-real-ip");
      jar.clear();
      requestHeaders.set("x-real-ip", IP);
      revalidatePath.mockClear();
      storage.reset();
      vi.spyOn(console, "error").mockImplementation(() => {});
      return () => vi.restoreAllMocks();
    });

    const signIn = async (adminId: string) => {
      const [admin] = await query<{
        role: "admin" | "owner";
        name: string;
        username: string;
        ver: number;
      }>("select role, name, username, session_version as ver from public.admins where id = $1", [
        adminId,
      ]);
      jar.set(SESSION_COOKIE, await signSession({ sub: adminId, ...admin }));
    };
    const refreshed = () => revalidatePath.mock.calls.map(([path]) => path);

    describe("gerbang aksi publik", () => {
      const good = { media_id: PIN(1), content: "Halo" };

      it("menolak sebelum menyentuh database bila permintaannya tidak wajar", async () => {
        const cases: [Request, number, string][] = [
          [post(good, { "sec-fetch-site": "cross-site" }), 403, "Permintaan lintas origin tidak diizinkan."],
          [post(good, { origin: "https://situs-lain.id" }), 403, "Origin permintaan tidak diizinkan."],
        ];
        for (const [request, status, error] of cases) {
          expect(await answer(await comment(request))).toEqual({ status, error });
        }
        expect(await query("select 1 from public.rate_limits")).toEqual([]);
      });

      it("menjelaskan isi yang salah", async () => {
        const cases: [Request, number, string][] = [
          [post(good, { "content-type": "text/plain" }), 415, "Content-Type harus application/json."],
          [post("{"), 400, "Body tidak valid."],
          [post({ ...good, content: "a".repeat(5000) }), 413, "Body permintaan terlalu besar."],
          [post({ ...good, content: " " }), 400, "Komentar kosong"],
          [post({ ...good, media_id: PIN(7) }), 404, "Media tidak ditemukan"],
        ];
        for (const [request, status, error] of cases) {
          expect(await answer(await comment(request))).toEqual({ status, error });
        }
      });

      it("menolak IP yang diblokir", async () => {
        expect(await answer(await comment(post(good, { "x-real-ip": BLOCKED_IP })))).toEqual({
          status: 403,
          error: "Kamu tidak dapat berkomentar.",
        });
      });

      it("kuota yang habis menyebutkan kapan boleh mencoba lagi", async () => {
        for (let use = 0; use < RATE_LIMITS.comment.limit; use += 1) {
          expect((await comment(post(good))).status).toBe(200);
        }
        const refused = await comment(post(good));
        expect(refused.status).toBe(429);
        expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
        expect((await comment(post(good, { "x-real-ip": "203.0.113.51" }))).status).toBe(200);
      });

      it("menolak bila kuotanya tidak bisa dipastikan", async () => {
        await breakTable("rate_limits");
        expect(await answer(await comment(post(good)))).toEqual({
          status: 503,
          error: "Layanan perlindungan permintaan sedang tidak tersedia.",
        });
      });

      it("kegagalan database tidak pernah bocor ke pengunjung", async () => {
        await breakTable("comments");
        expect(await answer(await comment(post(good)))).toEqual({
          status: 500,
          error: "Gagal menyimpan komentar",
        });
      });

      it("komentar yang tersimpan langsung menyegarkan halaman Pin-nya", async () => {
        expect(await answer(await comment(post({ ...good, author_name: " " })))).toMatchObject({
          status: 200,
          ok: true,
          comment: { content: "Halo", author_name: null },
        });
        expect(refreshed()).toEqual([`/pin/${PIN(1)}`]);
      });
    });

    describe("pengenalan pengunjung", () => {
      it("mematikan lonceng tidak membuat identitas baru", async () => {
        expect(await answer(await bell(post({ enabled: false })))).toEqual({
          status: 200,
          ok: true,
          enabled: false,
        });
        expect(jar.has(VISITOR_COOKIE)).toBe(false);
        expect(await query("select 1 from public.visitors")).toHaveLength(3);
      });

      it("menyalakannya menerbitkan identitas bertanda tangan yang tersimpan", async () => {
        expect((await bell(post({ enabled: true }))).status).toBe(200);
        const visitorId = await verifyVisitorToken(jar.get(VISITOR_COOKIE));
        expect(
          await query(
            "select ip_address, notifications_enabled from public.visitors where visitor_id = $1",
            [visitorId],
          ),
        ).toEqual([{ ip_address: IP, notifications_enabled: true }]);
      });

      it("cookie tanpa tanda tangan tidak dipercaya", async () => {
        jar.set(VISITOR_COOKIE, "pengunjung-a");
        await bell(post({ enabled: false }));
        expect(
          await query(
            "select notifications_enabled from public.visitors where visitor_id = 'pengunjung-a'",
          ),
        ).toEqual([{ notifications_enabled: true }]);
      });

      it("kunjungan tercatat, dan pemeliharaan terjadwal hanya berjalan sekali", async () => {
        storage.put(mediaInbox, "public/yatim.jpg", "public/dipakai.jpg");
        await query("update public.media set url = $1 where id = $2", [
          stored("media", "public/dipakai.jpg"),
          PIN(8),
        ]);
        await query(
          "insert into public.rate_limits (scope, key_hash, request_count, reset_at) values ('uji', 'lama', 1, now() - interval '3 days')",
        );
        expect((await track(post({}))).status).toBe(204);
        await settleBackground();
        expect(storage.files()).toEqual([`${mediaInbox}/public/dipakai.jpg`]);
        expect(await query("select 1 from public.rate_limits where key_hash = 'lama'")).toEqual([]);

        storage.put(mediaInbox, "public/yatim.jpg");
        expect((await track(post({}))).status).toBe(204);
        await settleBackground();
        expect(storage.files()).toHaveLength(2);
        expect(await query("select visit_count from public.visitors where ip_address = $1", [IP]))
          .toEqual([{ visit_count: 2 }]);
      });

      it("unggahan yang baru saja dikirim tidak ikut disapu", async () => {
        storage.put(mediaInbox, "public/lama.jpg", "public/baru.jpg");
        storage.replace(mediaInbox, "public/baru.jpg", { created: new Date() });
        await track(post({}));
        await settleBackground();
        expect(storage.files()).toEqual([`${mediaInbox}/public/baru.jpg`]);
      });

      it("sapuan berhenti bila database gagal ditanya, bukan menghapus semuanya", async () => {
        storage.put(mediaInbox, "public/yatim.jpg");
        await query("alter table public.media_slides rename to media_slides_hilang");
        try {
          await track(post({}));
          await settleBackground();
          expect(storage.files()).toEqual([`${mediaInbox}/public/yatim.jpg`]);
        } finally {
          await query("alter table public.media_slides_hilang rename to media_slides");
        }
      });
    });

    describe("mengirim Pin", () => {
      const upload = async (path: string, adminId?: string) => {
        storage.put(mediaInbox, path);
        const ticket = await signUploadTicket({
          kind: "media",
          bucket: mediaInbox,
          path,
          mime: "image/webp",
          size: SAMPLE_BYTES,
          ...(adminId ? { source: "admin", adminId } : { source: "public" }),
        });
        return { items: [{ ticket, width: 800, height: 600 }], allow_comments: true, title: "Kiriman" };
      };

      it("izin unggah memisahkan kiriman pengunjung dan admin", async () => {
        const file = { kind: "media", name: "a.webp", type: "image/webp", size: 10 };
        expect(await answer(await signUpload(post(file)))).toMatchObject({
          status: 200,
          bucket: mediaInbox,
          path: expect.stringMatching(/^public\//),
        });
        await signIn(ADMIN(1));
        expect(await answer(await signUpload(post(file)))).toMatchObject({
          path: expect.stringMatching(/^admin\//),
        });
        const song = { kind: "music", name: "a.mp3", type: "audio/mpeg", size: 10 };
        expect(await answer(await signUpload(post(song)))).toEqual({
          status: 403,
          error: "Tidak diizinkan.",
        });
      });

      it("kiriman pengunjung menunggu, tanpa menyegarkan halaman publik", async () => {
        expect(await answer(await createPin(post(await upload("public/a.webp"))))).toEqual({
          status: 200,
          ok: true,
          approved: false,
        });
        expect(await query("select status, ip_address from public.media where title = 'Kiriman'"))
          .toEqual([{ status: "pending", ip_address: IP }]);
        expect(refreshed()).not.toContain("/galeri");
      });

      it("kiriman admin langsung tayang", async () => {
        await signIn(ADMIN(1));
        const body = await upload("admin/a.webp", ADMIN(1));
        expect(await answer(await createPin(post(body)))).toMatchObject({ approved: true });
        expect(
          await query("select status, ip_address, uploader_name from public.media where title = 'Kiriman'"),
        ).toEqual([{ status: "approved", ip_address: null, uploader_name: "Admin Lama" }]);
        expect(storage.files()).toEqual([`${media}/admin/a.webp`]);
        expect(refreshed()).toContain("/galeri");
      });

      it("tiket admin tidak berlaku untuk orang lain, dan berkasnya dibuang", async () => {
        await signIn(ADMIN(2));
        const body = await upload("admin/a.webp", ADMIN(1));
        expect(await answer(await createPin(post(body)))).toEqual({
          status: 403,
          error: "Sesi admin tidak valid.",
        });
        expect(storage.files()).toEqual([]);
      });

      it("gangguan sesaat menjawab 5xx dan menyimpan unggahannya untuk diulang", async () => {
        const body = await upload("public/a.webp");
        await breakTable("media");
        expect((await createPin(post(body))).status).toBe(500);
        expect(storage.files()).toEqual([`${mediaInbox}/public/a.webp`]);
        await query("drop function public.sengaja_gagal() cascade");
        expect((await createPin(post(body))).status).toBe(200);
        expect(storage.files()).toEqual([`${mediaInbox}/public/a.webp`]);
      });

      describe("kiriman yang jawabannya hilang di jalan, lalu dikirim lagi", () => {
        const pins = () =>
          query("select status from public.media where title = 'Kiriman' order by created_at");

        it("tidak menjadi Pin kedua, dan dijawab seperti yang pertama", async () => {
          const body = await upload("public/a.webp");
          await createPin(post(body));
          expect(await answer(await createPin(post(body)))).toEqual({ status: 200, ok: true, approved: false });
          expect(await pins()).toEqual([{ status: "pending" }]);
          expect(storage.files()).toEqual([`${mediaInbox}/public/a.webp`]);
        });

        it("juga saat berkasnya sudah tayang dan tidak lagi di kotak masuk", async () => {
          await signIn(ADMIN(1));
          const body = await upload("admin/a.webp", ADMIN(1));
          await createPin(post(body));
          expect(await answer(await createPin(post(body)))).toEqual({ status: 200, ok: true, approved: true });
          expect(await pins()).toEqual([{ status: "approved" }]);
          expect(storage.files()).toEqual([`${media}/admin/a.webp`]);
        });

        it("tetapi berkas lama di dalam susunan baru tetap ditolak", async () => {
          const [first, second] = [await upload("public/a.webp"), await upload("public/b.webp")];
          await createPin(post(first));
          const mixed = { ...second, items: [...first.items, ...second.items] };
          expect(await answer(await createPin(post(mixed)))).toEqual({
            status: 409,
            error: "Tiket unggahan ini sudah digunakan.",
          });
          expect(await pins()).toHaveLength(1);
        });
      });

      it("isi yang ditolak ikut membuang unggahannya", async () => {
        const body = { ...(await upload("public/a.webp")), allow_comments: "ya" };
        expect((await createPin(post(body))).status).toBe(400);
        expect(storage.files()).toEqual([]);
      });
    });

    describe("masuk dan keluar", () => {
      const password = "sandi-benar-123";
      const login = (fields: Record<string, string> = {}) =>
        loginAction({}, form({ username: "Lama", password, ...fields }));
      const session = async () => verifySession(jar.get(SESSION_COOKIE) ?? "");
      beforeEach(async () => {
        await query("update public.admins set password_hash = $1", [await hashPassword(password)]);
      });

      it("sandi yang benar membuka sesi dan mengingat perangkatnya", async () => {
        await expect(login({ next: "/profil/media" })).rejects.toThrow("dialihkan ke /profil/media");
        // Sandi yang dipasang sebelum uji ini sudah menaikkan versi sesinya dari 3.
        expect(await session()).toMatchObject({ sub: ADMIN(1), ver: 4 });
        expect(jar.has(DEVICE_COOKIE)).toBe(true);
        expect(
          await query("select last_login_at is not null as seen from public.admins where id = $1", [
            ADMIN(1),
          ]),
        ).toEqual([{ seen: true }]);
      });

      it("tujuan di luar halaman kelola diabaikan", async () => {
        await expect(login({ next: "//situs-lain.id" })).rejects.toThrow("dialihkan ke /profil");
      });

      it("sandi salah, akun nonaktif, dan akun yang tidak ada dijawab sama", async () => {
        const wrong = "Username atau password salah";
        expect(await login({ password: "salah" })).toEqual({
          error: wrong,
          values: { username: "Lama" },
        });
        expect((await login({ username: "nonaktif" })).error).toBe(wrong);
        expect((await login({ username: "tidak-ada" })).error).toBe(wrong);
        expect(jar.size).toBe(0);
      });

      it("percobaan berulang ditahan, tetapi tidak mengunci perangkat tepercaya", async () => {
        await expect(login()).rejects.toThrow("dialihkan ke /profil");
        const device = jar.get(DEVICE_COOKIE)!;
        jar.clear();
        await query("update public.rate_limits set request_count = 1000");
        expect((await login()).error).toMatch(/^Terlalu banyak percobaan login\. Coba lagi dalam \d+ detik\.$/);
        jar.set(DEVICE_COOKIE, device);
        await expect(login()).rejects.toThrow("dialihkan ke /profil");
      });

      it("database yang bermasalah tidak dianggap salah sandi", async () => {
        await query("alter table public.admins rename to admins_hilang");
        try {
          expect((await login()).error).toBe("Layanan login sedang bermasalah. Coba lagi sebentar.");
        } finally {
          await query("alter table public.admins_hilang rename to admins");
        }
      });

      it("keluar mencabut salinan cookie-nya di server", async () => {
        await signIn(ADMIN(1));
        const copy = jar.get(SESSION_COOKIE)!;
        await expect(logoutAction()).rejects.toThrow("dialihkan ke /profil");
        expect(jar.has(SESSION_COOKIE)).toBe(false);
        jar.set(SESSION_COOKIE, copy);
        await expect(approveMedia(PIN(7))).rejects.toThrow("dialihkan ke /profil/login");
      });

      it("pemilik pertama bisa mendaftar, yang kedua tidak", async () => {
        const setup = () =>
          setupOwnerAction(
            {},
            form({ name: "Pemilik", username: "PemilikBaru", password, confirm: password }),
          );
        expect((await setup()).error).toBe("Owner sudah ada. Silakan login.");
        await query("delete from public.admins where role = 'owner'");
        await expect(setup()).rejects.toThrow("dialihkan ke /profil");
        const { sub } = (await session())!;
        expect(
          await query("select username, role, permissions -> 'blog' as blog from public.admins where id = $1", [
            sub,
          ]),
        ).toEqual([{ username: "pemilikbaru", role: "owner", blog: true }]);
      });
    });

    describe("aksi panel kelola", () => {
      it("menolak yang belum masuk, yang tanpa izin, dan id asing", async () => {
        await expect(deleteEvent(EVENT(1))).rejects.toThrow("dialihkan ke /profil/login");
        await signIn(ADMIN(1));
        await expect(deleteEvent(EVENT(1))).rejects.toThrow("dialihkan ke /profil");
        await signIn(ADMIN(2));
        expect(await deleteEvent("bukan-id")).toEqual({
          error: "Data tidak valid. Muat ulang halaman lalu coba lagi.",
        });
        expect(await query("select 1 from public.events")).toHaveLength(5);
      });

      it("lagu yang gagal disimpan bisa dikirim lagi dengan unggahan yang sama", async () => {
        await signIn(ADMIN(2));
        const path = "tracks/baru.mp3";
        storage.put(music, path);
        const song = {
          ticket: await signUploadTicket({
            kind: "music",
            bucket: music,
            path,
            mime: "audio/mpeg",
            size: SAMPLE_BYTES,
            source: "admin",
            adminId: ADMIN(2),
          }),
          title: "Lagu Baru",
          artist: "",
          durationSeconds: 30,
          contentHash: null,
          sortOrder: 0,
        };
        await breakTable("music_tracks");
        expect(await finalizeMusicUpload(song)).toEqual({ error: "Gagal menyimpan lagu." });
        expect(storage.files()).toEqual([`${music}/${path}`]);
        await query("drop function public.sengaja_gagal() cascade");
        expect(await finalizeMusicUpload(song)).toEqual({});
        expect(await finalizeMusicUpload(song)).toEqual({
          error: "Tiket unggahan audio ini sudah digunakan.",
        });
        expect(storage.files()).toEqual([`${music}/${path}`]);
      });

      describe("kunci unggahan", () => {
        const install = (key: string) => saveUploadKey(form({ storage_key: key }));
        const kept = () => query("select value from openweb.secrets where name = 'storage'");
        const ask = async () =>
          answer(await signUpload(post({ kind: "media", name: "a.jpg", type: "image/jpeg", size: 100 })));
        beforeEach(async () => {
          vi.stubEnv("SUPABASE_SECRET_KEY", "");
          await query("delete from openweb.secrets where name = 'storage'");
          return () => void vi.stubEnv("SUPABASE_SECRET_KEY", SECRET_KEY);
        });

        it("tanpa kunci unggahannya dijelaskan, dan hanya pemilik yang bisa memasangnya", async () => {
          expect(await ask()).toEqual({ status: 503, error: UPLOADS_NOT_READY });
          await expect(install(SECRET_KEY)).rejects.toThrow("dialihkan ke /profil/login");
          await signIn(ADMIN(1));
          await expect(install(SECRET_KEY)).rejects.toThrow("dialihkan ke /profil");
          expect(await kept()).toEqual([]);
        });

        it("kunci yang salah tidak pernah tersimpan maupun disebut", async () => {
          await signIn(ADMIN(2));
          for (const key of ["", "eyJhbGciOi.rahasia.lama", "sb_secret_proyek-lain"]) {
            const { error } = await install(key);
            expect(error).toMatch(/kunci/);
            if (key) expect(error).not.toContain(key);
          }
          storage.disturb("offline", "offline", "offline");
          expect((await install(SECRET_KEY)).error).toMatch(/tidak bisa dihubungi/);
          expect(await kept()).toEqual([]);
        });

        it("setelah dipasang, unggahan langsung jalan tanpa menyalakan ulang situsnya", async () => {
          await signIn(ADMIN(2));
          expect(await install(` ${SECRET_KEY}\n`)).toEqual({});
          expect(await kept()).toEqual([{ value: SECRET_KEY }]);
          expect(await ask()).toMatchObject({ status: 200, ticket: expect.any(String) });
        });
      });

      describe("gambar yang dikirim bersama formulir", () => {
        const [OLD, NEW] = [1, 2].map((n) => `0000000${n}-0000-4000-8000-000000000000.jpg`);
        const ticketFor = (path: string, over: Partial<UploadTicketPayload> = {}) =>
          signUploadTicket({
            kind: "member-photo",
            bucket: members,
            path,
            mime: "image/jpeg",
            size: SAMPLE_BYTES,
            source: "admin",
            adminId: ADMIN(2),
            ...over,
          });
        const save = (fields: Record<string, string | File>) =>
          saveMember(form({ id: MEMBER(1), name: "Nadia Putri", ...fields }));
        const photo = async () =>
          (await query<{ url: string | null }>("select photo_url as url from public.members where id = $1", [MEMBER(1)]))[0].url;
        beforeEach(async () => {
          await signIn(ADMIN(2));
          storage.put(members, OLD, NEW);
          await query("update public.members set photo_url = $1 where id = $2", [stored(members, OLD), MEMBER(1)]);
        });

        it("foto baru menggantikan yang lama, dan berkas lamanya dibuang", async () => {
          expect(await save({ photo_ticket: await ticketFor(NEW) })).toEqual({});
          expect(await photo()).toBe(stored(members, NEW));
          expect(storage.files()).toEqual([`${members}/${NEW}`]);
        });

        it("berkas lama tetap ada selama masih dipakai anggota lain", async () => {
          await query("update public.members set photo_url = $1 where id = $2", [stored(members, OLD), MEMBER(2)]);
          expect(await save({ photo_ticket: await ticketFor(NEW) })).toEqual({});
          expect(storage.files()).toContain(`${members}/${OLD}`);
        });

        it("bila anggotanya gagal disimpan, foto barunya yang dibuang", async () => {
          await breakTable("members");
          expect(await save({ photo_ticket: await ticketFor(NEW) })).toEqual({ error: "Gagal memperbarui anggota." });
          expect(await photo()).toBe(stored(members, OLD));
          expect(storage.files()).toEqual([`${members}/${OLD}`]);
        });

        it("tiket orang lain, jenis lain, atau folder lain ditolak", async () => {
          const refused = { error: "Tiket unggahan gambar tidak valid atau kedaluwarsa." };
          expect(await save({ photo_ticket: await ticketFor(NEW, { adminId: ADMIN(1) }) })).toEqual(refused);
          expect(await save({ photo_ticket: await ticketFor(NEW, { kind: "site-logo" }) })).toEqual(refused);
          expect(await save({ photo_ticket: await ticketFor(`lain/${NEW}`) })).toEqual(refused);
          expect(await photo()).toBe(stored(members, OLD));
        });

        it("berkas yang isinya bukan gambar dibuang", async () => {
          storage.replace(members, NEW, { bytes: new Uint8Array(SAMPLE_BYTES) });
          expect(await save({ photo_ticket: await ticketFor(NEW) })).toEqual({
            error: "Isi file gambar tidak valid atau gagal diverifikasi.",
          });
          expect(storage.files()).toEqual([`${members}/${OLD}`]);
        });

        it("foto kecil yang terkirim tanpa tiket tetap diperiksa dan tersimpan", async () => {
          const fake = new File([new Uint8Array(SAMPLE_BYTES)], "a.jpg", { type: "image/jpeg" });
          expect(await save({ photo: fake })).toEqual({ error: "Isi file tidak cocok dengan format gambar." });
          expect(await save({ photo: sampleFile("a.mp4") })).toMatchObject({ error: expect.any(String) });
          expect(await photo()).toBe(stored(members, OLD));

          expect(await save({ photo: sampleFile("a.jpg") })).toEqual({});
          const url = (await photo())!;
          expect(url).not.toBe(stored(members, OLD));
          expect(storage.files()).toContain(`${members}/${url.split("/").at(-1)}`);
          storage.outage((bucket) => bucket === members);
          expect(await save({ photo: sampleFile("a.jpg") })).toEqual({ error: "Gagal mengunggah gambar" });
        });

        it("gambar isi artikel dijawab dengan alamat publiknya", async () => {
          const path = `in-${NEW}`;
          storage.put(blog, path);
          const ticket = await ticketFor(path, { kind: "blog-inline", bucket: blog });
          expect(await answer(await articleImage(post({ ticket })))).toEqual({ status: 200, url: stored(blog, path) });
          await signIn(ADMIN(1));
          expect((await articleImage(post({ ticket }))).status).toBe(403);
        });
      });

      it("halaman hanya disegarkan bila perubahannya tersimpan", async () => {
        await signIn(ADMIN(2));
        expect(await deleteEvent(EVENT(99))).toEqual({
          error: "Data tidak ditemukan atau sudah berubah. Muat ulang halaman lalu coba lagi.",
        });
        expect(refreshed()).toEqual([]);
        expect(await deleteEvent(EVENT(1))).toEqual({});
        expect(refreshed()).toContain("/agenda");
      });
    });
  });
}
