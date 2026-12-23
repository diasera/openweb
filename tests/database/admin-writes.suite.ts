import { describe, expect, it } from "vitest";
import {
  createAdmin,
  createOwner,
  deleteAdmin,
  findSignInAccount,
  getPasswordHash,
  recordSignIn,
  revokeSessions,
  updateAdmin,
  updateOwnAccount,
} from "@/lib/store/accounts";
import {
  addNotification,
  type AlbumDraft,
  articleFilesInUse,
  deleteAlbum,
  deleteEvent,
  deleteNotification,
  deletePost,
  type PostDraft,
  saveAlbum,
  saveEvent,
  savePost,
  setPostStatus,
} from "@/lib/store/content";
import { applyDataRetention } from "@/lib/store/maintenance";
import { relinkMember } from "@/lib/store/mentions";
import {
  deleteMember,
  type MemberDraft,
  memberPhotoInUse,
  readSettingsImages,
  saveMember,
  saveSettings,
  siteImageInUse,
} from "@/lib/store/site";
import { ADMIN, ALBUM, EVENT, id, MEMBER, PIN, POST, type Site } from "./site";

export function describeAdminWrites({ query, breakTable }: Site) {
  const row = async (table: string, rowId: string, columns = "*") =>
    (
      await query<Record<string, unknown>>(`select ${columns} from public.${table} where id = $1`, [
        rowId,
      ])
    )[0];
  const only = async (sql: string) => (await query<Record<string, unknown>>(sql))[0];
  const mentions = async (column: string, value: string) =>
    (
      await query<{ id: string }>(
        `select coalesce(blog_post_id, member_id) as id from public.member_mentions
         where ${column} = $1 and blog_post_id is not null order by 1`,
        [value],
      )
    ).map((mention) => mention.id);

  describe("agenda", () => {
    const event = {
      title: "Lomba",
      description: null,
      location: "Lapangan",
      url: "/agenda",
      starts_at: "2027-01-02T03:04:00.000Z",
      ends_at: null,
      is_published: true,
    };

    it("menambah dan mengubah acara", async () => {
      await saveEvent(null, event, ADMIN(1));
      expect(await only("select * from public.events where title = 'Lomba'")).toMatchObject({
        location: "Lapangan",
        starts_at: new Date(event.starts_at),
        ends_at: null,
        created_by: ADMIN(1),
      });
      await saveEvent(EVENT(1), { ...event, ends_at: "2027-01-02T05:00:00.000Z" }, ADMIN(1));
      expect(await row("events", EVENT(1))).toMatchObject({
        title: "Lomba",
        ends_at: new Date("2027-01-02T05:00:00.000Z"),
        // Pembuatnya tidak berganti saat acaranya diedit.
        created_by: null,
      });
    });

    it("menghapus acara; albumnya hanya terlepas", async () => {
      await deleteEvent(EVENT(4));
      expect(await row("albums", ALBUM(1), "event_id")).toEqual({ event_id: null });
      const missing = expect.objectContaining({ status: 404 });
      await expect(deleteEvent(EVENT(4))).rejects.toEqual(missing);
      await expect(saveEvent(EVENT(4), event, ADMIN(1))).rejects.toEqual(missing);
    });
  });

  describe("album", () => {
    const save = (
      albumId: string | null,
      over: Partial<AlbumDraft> = {},
      permissions = { adminId: ADMIN(1), seesDrafts: false },
    ) => saveAlbum(albumId, { title: "Kemah", description: null, eventId: null, ...over }, permissions);

    it("album baru mendapat alamat yang belum dipakai", async () => {
      expect(await save(null)).toEqual(["kemah-2"]);
      expect(await save(null, { title: "日本" })).toEqual(["album"]);
      expect(await only("select * from public.albums where slug = 'kemah-2'")).toMatchObject({
        title: "Kemah",
        created_by: ADMIN(1),
        previous_slugs: [],
      });
    });

    it("dua album berjudul sama yang disimpan bersamaan tidak berebut alamat", async () => {
      const saved = await Promise.all([1, 2, 3].map(() => save(null, { title: "Wisata" })));
      expect(saved.flat().sort()).toEqual(["wisata", "wisata-2", "wisata-3"]);
    });

    it("ganti judul mengalihkan alamat lamanya; menyimpan ulang tidak menggesernya", async () => {
      expect(await save(ALBUM(1), { title: "Perkemahan" })).toEqual(["perkemahan", "kemah"]);
      expect(await row("albums", ALBUM(1), "slug, previous_slugs")).toEqual({
        slug: "perkemahan",
        previous_slugs: ["kemah", "kemping"],
      });
      expect(await save(ALBUM(1), { title: "Perkemahan", description: "Baru" })).toEqual([
        "perkemahan",
        "perkemahan",
      ]);
      expect(await row("albums", ALBUM(1), "previous_slugs, description")).toEqual({
        previous_slugs: ["kemah", "kemping"],
        description: "Baru",
      });
      // Varian bernomor milik album itu sendiri dipertahankan.
      await query("update public.albums set slug = 'perkemahan-7' where id = $1", [ALBUM(1)]);
      expect(await save(ALBUM(1), { title: "Perkemahan" })).toEqual([
        "perkemahan-7",
        "perkemahan-7",
      ]);
    });

    it("acara draf hanya bisa ditautkan oleh yang boleh melihatnya", async () => {
      const hidden = "Acara tidak ditemukan atau belum diterbitkan.";
      await expect(save(ALBUM(1), { eventId: EVENT(5) })).rejects.toThrow(hidden);
      await expect(save(null, { eventId: EVENT(99) })).rejects.toThrow(hidden);
      const owner = { adminId: ADMIN(2), seesDrafts: true };
      await expect(save(null, { eventId: EVENT(99) }, owner)).rejects.toThrow(hidden);
      await save(ALBUM(1), { eventId: EVENT(5) }, owner);
      expect(await row("albums", ALBUM(1), "event_id")).toEqual({ event_id: EVENT(5) });
      // Tautan yang sudah ada boleh ikut disimpan oleh admin tanpa izin agenda.
      await save(ALBUM(2), { title: "Kosong", eventId: EVENT(5) });
      await save(ALBUM(3), { title: "Kemah Dua", eventId: EVENT(1) });
      expect(await row("albums", ALBUM(3), "event_id")).toEqual({ event_id: EVENT(1) });
    });

    it("menghapus album; Pin di dalamnya hanya terlepas", async () => {
      expect(await deleteAlbum(ALBUM(1))).toBe("kemah");
      expect(await row("media", PIN(1), "album_id, status")).toEqual({
        album_id: null,
        status: "approved",
      });
      await expect(deleteAlbum(ALBUM(1))).rejects.toMatchObject({ status: 404 });
      await expect(save(ALBUM(1))).rejects.toThrow("Album tidak ditemukan.");
    });
  });

  describe("artikel", () => {
    const author = { id: ADMIN(1), name: "Raka Pratama" };
    const draft = (over: Partial<PostDraft> = {}): PostDraft => ({
      title: "Artikel Baru",
      excerpt: null,
      category: null,
      tags: null,
      content_html: "<p>Halo &amp; selamat datang, Nadia Putri</p>",
      content_json: { type: "doc", content: [] },
      status: "draft",
      ...over,
    });

    it("draf baru belum punya tanggal terbit, dan teks polosnya terisi", async () => {
      const saved = await savePost(null, draft(), author);
      expect(saved).toEqual({ id: expect.any(String), slug: "artikel-baru", previous: null });
      expect(await row("blog_posts", saved.id)).toMatchObject({
        status: "draft",
        published_at: null,
        author_id: ADMIN(1),
        author_name: "Raka Pratama",
        content_text: "Halo & selamat datang, Nadia Putri",
        content_json: { type: "doc", content: [] },
        cover_image_url: null,
      });
      // Isi menyebut Nadia, penulisnya Raka.
      expect(await mentions("blog_post_id", saved.id)).toHaveLength(2);
    });

    it("tanggal terbit hanya diisi saat pertama kali terbit", async () => {
      const { id: postId } = await savePost(null, draft({ status: "published" }), author);
      const { published_at: first } = await row("blog_posts", postId);
      expect(first).toBeInstanceOf(Date);
      await setPostStatus(postId, "archived");
      expect(await setPostStatus(postId, "published")).toBe("artikel-baru");
      await savePost(postId, draft({ status: "published" }), author);
      expect(await row("blog_posts", postId, "published_at, status")).toEqual({
        published_at: first,
        status: "published",
      });
      await setPostStatus(POST(3), "published");
      expect((await row("blog_posts", POST(3))).published_at).toBeInstanceOf(Date);
    });

    it("hanya alamat yang pernah terbit yang dialihkan", async () => {
      expect(await savePost(POST(1), draft({ status: "published" }), author)).toMatchObject({
        slug: "artikel-baru",
        previous: { slug: "cerita-kemah", content_html: "<p>Kami berkemah</p>" },
      });
      expect(await row("blog_posts", POST(1), "previous_slugs")).toEqual({
        previous_slugs: ["cerita-kemah", "kisah"],
      });
      await savePost(POST(3), draft({ title: "Draf Lain" }), author);
      expect(await row("blog_posts", POST(3), "slug, previous_slugs")).toEqual({
        slug: "draf-lain",
        previous_slugs: ["kisah"],
      });
    });

    it("sampul hanya berubah bila dikirim, dan penulis aslinya bertahan", async () => {
      const cover = "https://contoh.id/sampul.webp";
      await savePost(POST(2), draft({ cover_image_url: cover }), author);
      await savePost(POST(2), draft(), author);
      expect(await row("blog_posts", POST(2), "cover_image_url, author_name, author_id")).toEqual({
        cover_image_url: cover,
        author_name: null,
        author_id: null,
      });
      expect((await savePost(POST(2), draft({ cover_image_url: null }), author)).previous)
        .toMatchObject({ cover_image_url: cover });
      expect(await row("blog_posts", POST(2), "cover_image_url")).toEqual({
        cover_image_url: null,
      });
    });

    it("sebutan anggota mengikuti isinya yang terbaru", async () => {
      await savePost(POST(1), draft({ content_html: "<p>Salsa Amira datang</p>" }), author);
      expect(await mentions("blog_post_id", POST(1))).toEqual([POST(1)]);
      expect(
        await query("select member_id from public.member_mentions where blog_post_id = $1", [
          POST(1),
        ]),
      ).toEqual([{ member_id: MEMBER(3) }]);
      await savePost(POST(1), draft({ content_html: "<p>Sepi</p>" }), author);
      expect(await mentions("blog_post_id", POST(1))).toEqual([]);
    });

    it("artikel dan sebutannya tersimpan bersama atau tidak sama sekali", async () => {
      await breakTable("member_mentions");
      await expect(savePost(null, draft(), author)).rejects.toThrow();
      await expect(savePost(POST(1), draft(), author)).rejects.toThrow();
      expect(await query("select 1 from public.blog_posts where title = 'Artikel Baru'")).toEqual(
        [],
      );
    });

    it("dua artikel berjudul sama tidak berebut alamat", async () => {
      const saved = await Promise.all([1, 2].map(() => savePost(null, draft(), author)));
      expect(saved.map((post) => post.slug).sort()).toEqual(["artikel-baru", "artikel-baru-2"]);
    });

    it("menghapus artikel mengembalikan gambar yang perlu dibersihkan", async () => {
      expect(await deletePost(POST(1))).toEqual({
        slug: "cerita-kemah",
        cover_image_url: null,
        content_html: "<p>Kami berkemah</p>",
      });
      const missing = expect.objectContaining({ status: 404 });
      await expect(deletePost(POST(1))).rejects.toEqual(missing);
      await expect(savePost(POST(1), draft(), author)).rejects.toEqual(missing);
      await expect(setPostStatus(POST(1), "draft")).rejects.toEqual(missing);
    });

    it("mengenali gambar yang masih muncul di sampul atau isi artikel mana pun", async () => {
      await savePost(
        POST(3),
        draft({
          cover_image_url: "https://contoh.id/blog/cover-1.webp",
          content_html: '<img src="https://contoh.id/blog/in-1.webp">',
        }),
        author,
      );
      const names = ["cover-1.webp", "in-1.webp", "in-2.webp", "", "%"];
      expect(await articleFilesInUse(names)).toEqual(new Set(["cover-1.webp", "in-1.webp"]));
      expect(await articleFilesInUse([])).toEqual(new Set());
    });
  });

  describe("anggota", () => {
    const member = (over: Partial<MemberDraft> = {}): MemberDraft => ({
      name: "Anggota Baru",
      nim: null,
      position: null,
      bio: null,
      is_pengurus: false,
      sort_order: 4,
      ...over,
    });

    it("anggota baru tidak pernah memakai alamat milik halaman kelola", async () => {
      expect(await saveMember(null, member())).toEqual({
        id: expect.any(String),
        slug: "anggota-baru",
        previous: null,
      });
      expect((await saveMember(null, member({ name: "Media" }))).slug).not.toBe("media");
      expect((await saveMember(null, member({ name: "Nadia Putri" }))).slug).toBe("nadia-putri-2");
    });

    it("ganti nama mengalihkan profil lamanya; foto hanya berubah bila dikirim", async () => {
      await query("update public.members set photo_url = 'https://contoh.id/n.webp' where id = $1", [
        MEMBER(1),
      ]);
      expect(await saveMember(MEMBER(1), member({ name: "Nadia P" }))).toEqual({
        id: MEMBER(1),
        slug: "nadia-p",
        previous: expect.objectContaining({
          name: "Nadia Putri",
          slug: "nadia-putri",
          photo_url: "https://contoh.id/n.webp",
        }),
      });
      expect(await row("members", MEMBER(1))).toMatchObject({
        previous_slugs: ["nadia-putri", "nadia"],
        photo_url: "https://contoh.id/n.webp",
        nim: null,
        sort_order: 4,
      });
      expect(await memberPhotoInUse("https://contoh.id/n.webp")).toBe(true);
      await saveMember(MEMBER(1), member({ name: "Nadia P", photo_url: null }));
      expect(await memberPhotoInUse("https://contoh.id/n.webp")).toBe(false);
    });

    it("menghapus anggota beserta tag dan sebutannya", async () => {
      expect(await deleteMember(MEMBER(1))).toEqual({ slug: "nadia-putri", photo_url: null });
      expect(
        await query("select 1 from public.member_mentions where member_id = $1", [MEMBER(1)]),
      ).toEqual([]);
      await expect(deleteMember(MEMBER(1))).rejects.toMatchObject({ status: 404 });
      await expect(saveMember(MEMBER(1), member())).rejects.toThrow("Anggota tidak ditemukan.");
    });

    it("nama yang berganti dicocokkan lagi dengan artikel, sedangkan tag Pin dibiarkan", async () => {
      await query("update public.blog_posts set content_html = '<p>Bersama Bimo Sakti</p>' where id = $1", [
        POST(2),
      ]);
      for (const [name, mentioned] of [
        ["Bimo Sakti", [POST(2)]],
        ["Tidak Pernah Disebut", []],
      ] as const) {
        await saveMember(MEMBER(1), member({ name }));
        await relinkMember(MEMBER(1));
        expect(await mentions("member_id", MEMBER(1))).toEqual(mentioned);
        expect(
          await query(
            "select 1 from public.member_mentions where member_id = $1 and media_id is not null",
            [MEMBER(1)],
          ),
        ).toHaveLength(3);
      }
      await relinkMember(MEMBER(99));
    });
  });

  describe("pengaturan situs", () => {
    it("menyimpan satu bagian tanpa menyentuh bagian lain", async () => {
      const before = await readSettingsImages();
      await saveSettings(
        { tagline: "Halo", social: { instagram: "https://contoh.id/ig" }, theme: null },
        before.updated_at,
      );
      expect(await only("select * from public.site_settings")).toMatchObject({
        site_name: "Situs Uji",
        misi: ["Satu", "Dua"],
        tagline: "Halo",
        social: { instagram: "https://contoh.id/ig" },
        theme: null,
      });
      await saveSettings(
        { misi: ["Tiga"], content_labels: { memberSingular: "Warga" } },
        (await readSettingsImages()).updated_at,
      );
      expect(await only("select * from public.site_settings")).toMatchObject({
        misi: ["Tiga"],
        content_labels: { memberSingular: "Warga" },
        social: { instagram: "https://contoh.id/ig" },
      });
    });

    it("tidak menimpa perubahan dari sesi lain", async () => {
      const { updated_at: seen } = await readSettingsImages();
      await saveSettings({ tagline: "Pertama" }, seen);
      await expect(saveSettings({ tagline: "Kedua" }, seen)).rejects.toThrow(
        "Pengaturan berubah di sesi lain. Muat ulang halaman lalu simpan kembali.",
      );
      expect(await only("select tagline from public.site_settings")).toEqual({
        tagline: "Pertama",
      });
    });

    it("mengenali gambar yang masih terpasang", async () => {
      const { updated_at: seen } = await readSettingsImages();
      await saveSettings({ logo_url: "https://contoh.id/logo.webp" }, seen);
      expect(await siteImageInUse("https://contoh.id/logo.webp")).toBe(true);
      expect(await siteImageInUse("https://contoh.id/lain.webp")).toBe(false);
    });
  });

  describe("akun pengelola", () => {
    const account = (over = {}) => ({
      name: "Baru",
      username: "baru",
      passwordHash: "sandi-acak-9",
      permissions: { media: true },
      ...over,
    });
    const version = async (adminId: string) =>
      (await row("admins", adminId, "session_version")).session_version;

    it("login mendapat akun dan sandinya secara terpisah", async () => {
      const found = await findSignInAccount("lama");
      expect(found?.passwordHash).toBe("sandi-acak-1");
      expect(found?.account).toMatchObject({ id: ADMIN(1), permissions: { media: true } });
      expect(found?.account).not.toHaveProperty("password_hash");
      expect(await findSignInAccount("tidak-ada")).toBeNull();
      expect(await getPasswordHash(ADMIN(2))).toBe("sandi-acak-2");
      await recordSignIn(ADMIN(1));
      expect((await row("admins", ADMIN(1))).last_login_at).toBeInstanceOf(Date);
    });

    it("pemilik situs hanya bisa satu, walau dua pendaftaran datang bersamaan", async () => {
      await expect(createOwner(account())).rejects.toThrow(
        "Owner sudah dibuat oleh permintaan lain. Silakan login.",
      );
      await query("delete from public.admins where role = 'owner'");
      const attempts = await Promise.allSettled([
        createOwner(account()),
        createOwner(account({ username: "kedua" })),
      ]);
      expect(attempts.map((attempt) => attempt.status).sort()).toEqual(["fulfilled", "rejected"]);
      const [created] = attempts.flatMap((attempt) =>
        attempt.status === "fulfilled" ? [attempt.value] : [],
      );
      expect(created).toMatchObject({ role: "owner", is_active: true, session_version: 1 });
      expect(created).not.toHaveProperty("password_hash");
    });

    it("menambah admin; nama pengguna yang sama ditolak", async () => {
      await createAdmin(account());
      expect((await findSignInAccount("baru"))?.account).toMatchObject({
        role: "admin",
        is_active: true,
        permissions: { media: true },
      });
      await expect(createAdmin(account())).rejects.toThrow("Username sudah dipakai.");
    });

    it("sandi baru atau akun yang dimatikan mencabut sesinya, perubahan lain tidak", async () => {
      const patch = { name: "Admin", permissions: { blog: true }, is_active: true };
      await updateAdmin(ADMIN(1), patch);
      expect(await version(ADMIN(1))).toBe(3);
      expect(await getPasswordHash(ADMIN(1))).toBe("sandi-acak-1");
      await updateAdmin(ADMIN(1), { ...patch, passwordHash: "ganti" });
      expect(await version(ADMIN(1))).toBe(4);
      await updateAdmin(ADMIN(1), { ...patch, is_active: false });
      expect(await version(ADMIN(1))).toBe(5);
    });

    it("akun pemilik tidak bisa diubah atau dihapus lewat menu Admin", async () => {
      const refused = "Admin tidak ditemukan atau akun owner dipilih.";
      const patch = { name: "Curi", permissions: {}, is_active: false };
      await expect(updateAdmin(ADMIN(2), patch)).rejects.toThrow(refused);
      await expect(deleteAdmin(ADMIN(2))).rejects.toThrow(refused);
      await deleteAdmin(ADMIN(1));
      await expect(deleteAdmin(ADMIN(1))).rejects.toThrow(refused);
    });

    it("mengubah akun sendiri mengembalikan versi sesi yang baru", async () => {
      expect(await updateOwnAccount(ADMIN(2), { name: "Nama Baru" })).toMatchObject({
        name: "Nama Baru",
        session_version: 1,
      });
      expect(
        await updateOwnAccount(ADMIN(2), { name: "Nama Baru", passwordHash: "ganti" }),
      ).toMatchObject({ session_version: 2, role: "owner" });
    });

    it("keluar mencabut sesinya, tetapi cookie lama tidak menyentuh sesi yang lebih baru", async () => {
      await revokeSessions(ADMIN(1), 3);
      expect(await version(ADMIN(1))).toBe(4);
      await query("update public.admins set session_version = 7 where id = $1", [ADMIN(1)]);
      await revokeSessions(ADMIN(1), 3);
      expect(await version(ADMIN(1))).toBe(7);
    });
  });

  describe("pengumuman", () => {
    it("menambah dan menghapus pengumuman", async () => {
      const added = await addNotification(
        { title: "Halo", body: null, url: "/blog/baru" },
        ADMIN(2),
      );
      expect(await row("notifications", added, "title, body, url, created_by")).toEqual({
        title: "Halo",
        body: null,
        url: "/blog/baru",
        created_by: ADMIN(2),
      });
      await deleteNotification(added);
      await expect(deleteNotification(added)).rejects.toMatchObject({ status: 404 });
    });
  });

  describe("retensi data", () => {
    const old = "now() - interval '100 days'";

    it("melupakan data teknis yang lewat masanya, dan hanya itu", async () => {
      await query(`update public.visitors set last_seen_at = ${old}, user_agent = 'Lama' where visitor_id in ('pengunjung-a', 'pengunjung-b')`);
      await query(`update public.comments set created_at = ${old}, user_agent = 'Lama' where author_name = 'Tamu 1'`);
      await query(`update public.messages set created_at = ${old} where id = '${id(9, 1)}'`);
      await query(`update public.media set created_at = ${old} where id = '${PIN(7)}'`);
      await query(`update public.media set ip_address = '203.0.113.9' where id = '${PIN(8)}'`);
      await query(`update public.push_subscriptions set created_at = ${old}, user_agent = 'Lama'`);
      await query(`insert into public.push_subscriptions (visitor_id, endpoint, p256dh, auth, created_at) values
        ('hilang', 'https://push.contoh.id/3', 'k', 'r', ${old}), ('hilang', 'https://push.contoh.id/4', 'k', 'r', now())`);
      await query(`update public.banned_ips set created_at = ${old} where ip_address = '198.51.100.1'`);
      await query(`insert into public.rate_limits (scope, key_hash, request_count, reset_at) values
        ('uji', 'lama', 1, now() - interval '2 days'), ('uji', 'baru', 1, now() - interval '1 hour')`);

      await applyDataRetention(90);

      expect(
        await query("select visitor_id, ip_address, device, user_agent, visit_count from public.visitors order by visitor_id"),
      ).toEqual([
        // Pelanggan lonceng tetap dikenali, tanpa keterangan perangkatnya.
        { visitor_id: "pengunjung-a", ip_address: null, device: null, user_agent: null, visit_count: 4 },
        { visitor_id: "pengunjung-c", ip_address: null, device: null, user_agent: null, visit_count: 1 },
      ]);
      expect(
        await query("select count(*)::int as n, count(ip_address)::int as with_ip, count(user_agent)::int as with_agent from public.comments"),
      ).toEqual([{ n: 131, with_ip: 129, with_agent: 0 }]);
      expect(await row("messages", id(9, 1), "ip_address, content")).toEqual({
        ip_address: null,
        content: "Lama tapi disorot",
      });
      expect(await row("media", PIN(7), "ip_address")).toEqual({ ip_address: null });
      expect(await row("media", PIN(8), "ip_address")).toEqual({ ip_address: "203.0.113.9" });
      expect(
        await query("select endpoint, user_agent from public.push_subscriptions order by endpoint"),
      ).toEqual([1, 2, 4].map((n) => ({ endpoint: `https://push.contoh.id/${n}`, user_agent: null })));
      expect(await query("select ip_address from public.banned_ips")).toEqual([
        { ip_address: "203.0.113.7" },
      ]);
      expect(await query("select key_hash from public.rate_limits")).toEqual([
        { key_hash: "baru" },
      ]);
    });

    it("bila satu langkah gagal, tidak ada yang terhapus sebagian", async () => {
      await query(`update public.visitors set last_seen_at = ${old}`);
      await query(`update public.banned_ips set created_at = ${old}`);
      await breakTable("banned_ips");
      await expect(applyDataRetention(90)).rejects.toThrow();
      expect(await query("select 1 from public.visitors")).toHaveLength(3);
    });
  });
}
