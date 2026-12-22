import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

/**
 * Jalankan supabase/schema.sql DUA KALI di Postgres sungguhan (PGlite/WASM)
 * untuk membuktikan idempoten, lalu uji fungsi, RLS, dan grant penting
 * sebagai role `anon` — sama seperti klien publik Supabase.
 */
const schema = await readFile("supabase/schema.sql", "utf8");
const db = new PGlite({ extensions: { pgcrypto } });

// Objek bawaan Supabase yang tidak ada di Postgres polos.
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
`);

for (const run of [1, 2]) {
  try {
    await db.exec(schema);
  } catch (error) {
    const position = Number(error.position ?? 0);
    const near = position ? schema.slice(Math.max(0, position - 160), position + 80) : "";
    throw new Error(`schema.sql gagal pada run ${run}: ${error.message}\n${near}`);
  }
}

const rows = async (sql, params) => (await db.query(sql, params)).rows;

// Migrasi sakelar judul hero: instalasi lama yang menyembunyikan judul dengan
// simbol (mis. ".") dikonversi sekali; judul biasa tidak disentuh.
for (const [legacyTitle, expected] of [
  [".", { hero_show_title: false, hero_title: null }],
  ["Halo dunia", { hero_show_title: true, hero_title: "Halo dunia" }],
]) {
  await db.exec("alter table public.site_settings drop column hero_show_title");
  await db.query("update public.site_settings set hero_title = $1 where id = 1", [legacyTitle]);
  await db.exec(schema);
  const [hero] = await rows("select hero_show_title, hero_title from public.site_settings where id = 1");
  assert.deepEqual(hero, expected, `migrasi hero_show_title untuk judul ${JSON.stringify(legacyTitle)}`);
}
await db.exec("update public.site_settings set hero_title = null, hero_show_title = true where id = 1");

// Tab ke-4 bilah navigasi: instalasi lama mendapat Blog (tampilan tidak
// berubah), hanya empat tujuan yang diterima, dan klien publik bisa membacanya.
const navTab = async () =>
  (await rows("select nav_tab from public.site_settings where id = 1"))[0].nav_tab;
assert.equal(await navTab(), "blog", "tab ke-4 bawaan adalah Blog");
await db.exec("alter table public.site_settings drop column nav_tab");
await db.exec(schema);
assert.equal(await navTab(), "blog", "upgrade dari skema lama mengisi Blog");
await db.exec("update public.site_settings set nav_tab = 'anggota' where id = 1");
await db.exec(schema);
assert.equal(await navTab(), "anggota", "menjalankan ulang schema tidak menimpa pilihan admin");
await assert.rejects(
  db.exec("update public.site_settings set nav_tab = 'tersimpan' where id = 1"),
  /site_settings_nav_tab_check/,
  "tujuan di luar daftar ditolak",
);
await db.exec("update public.site_settings set nav_tab = 'blog' where id = 1");

const asRole = async (role, sql, params) => {
  await db.exec(`set role ${role}`);
  try {
    return await rows(sql, params);
  } finally {
    await db.exec("reset role");
  }
};
const rejects = async (role, sql, pattern) => {
  await assert.rejects(asRole(role, sql), pattern);
};

assert.deepEqual(
  await asRole("anon", "select nav_tab from public.site_settings where id = 1"),
  [{ nav_tab: "blog" }],
  "pengunjung membaca tab ke-4 untuk menyusun bilah navigasi",
);

// Bucket privat inbox untuk kiriman yang belum dimoderasi.
const buckets = await rows("select id, public from storage.buckets order by id");
for (const inbox of ["media-inbox", "music-inbox"]) {
  assert.ok(buckets.some((b) => b.id === inbox && b.public === false), `bucket ${inbox} harus privat`);
}

// Rate limit atomik.
const limit = await rows(`
  select (select allowed from public.consume_rate_limit('t:x', repeat('a', 64), 2, 60)) as a1,
         (select allowed from public.consume_rate_limit('t:x', repeat('a', 64), 2, 60)) as a2,
         (select allowed from public.consume_rate_limit('t:x', repeat('a', 64), 2, 60)) as a3`);
assert.deepEqual(limit[0], { a1: true, a2: true, a3: false });

// Like pesan: satu pengunjung satu like, counter atomik.
await db.exec("insert into public.messages (content) values ('halo')");
const [{ id: messageId }] = await rows("select id from public.messages limit 1");
await rows("select * from public.like_message($1, 'v1')", [messageId]);
await rows("select * from public.like_message($1, 'v1')", [messageId]);
const liked = await rows("select * from public.like_message($1, 'v2')", [messageId]);
assert.equal(liked[0].total_likes, 2);

// Versi sesi admin naik hanya saat password/aktif berubah; username wajib lowercase.
await db.exec(`
  insert into public.admins (name, username, password_hash, role) values ('Owner', 'owner', 'x', 'owner');
  update public.admins set name = 'Owner 2' where username = 'owner';
  update public.admins set password_hash = 'y' where username = 'owner';`);
const [{ session_version }] = await rows("select session_version from public.admins where username = 'owner'");
assert.equal(session_version, 2);
await assert.rejects(
  rows("insert into public.admins (name, username, password_hash) values ('Admin', 'AdminBesar', 'x')"),
  /admins_username_lowercase_check/,
);

// Data uji konten publik.
await db.exec(`
  insert into public.members (name, slug, position, nim) values ('Siti Sholeh', 'siti-sholeh', 'Ketua', '2301');
  insert into public.media (type, title, caption, url, status, created_at) values
    ('photo', 'Kemah Bakti', 'Api unggun', 'https://x/media/a.jpg', 'approved', now() - interval '1 year'),
    ('photo', 'Rapat', 'Rapat rutin', 'https://x/media/b.jpg', 'approved', now()),
    ('photo', 'Kemah rahasia', 'pending', 'https://x/media/c.jpg', 'pending', now() - interval '2 years');
  insert into public.blog_posts (title, slug, excerpt, content_html, status, published_at) values
    ('Berkemah di Gunung', 'berkemah-di-gunung', 'Cerita', '<p>Kegiatan berkemah <img src="https://x/storage/v1/object/public/blog/in-abc.webp"></p>', 'published', now()),
    ('Draft kemah', 'draft-kemah', null, '<p>rahasia</p>', 'draft', null);`);

// Pencarian: awalan kata + stemming Indonesia; draf/pending tidak bocor.
const search = await asRole("anon", "select kind, title from public.search_site('kem', 5)");
assert.deepEqual(
  search.map((r) => r.title).sort(),
  ["Berkemah di Gunung", "Kemah Bakti"],
  "pencarian anon hanya konten publik",
);
const byNim = await asRole("anon", "select kind from public.search_site('2301', 5)");
assert.deepEqual(byNim.map((r) => r.kind), ["member"]);
await asRole("anon", "select * from public.search_site($1, 5)", ["100% & (a|b) :* '"]);

// Kenangan hari ini: hanya approved dari tahun sebelumnya; zona waktu tak valid jatuh aman.
const memories = await asRole("anon", "select title from public.media_on_this_day('Asia/Jakarta', 12)");
assert.deepEqual(memories.map((r) => r.title), ["Kemah Bakti"]);
const memoriesInvalidTz = await asRole("anon", "select title from public.media_on_this_day('Invalid/Zone', 12)");
assert.deepEqual(memoriesInvalidTz.map((r) => r.title), ["Kemah Bakti"]);

// Kolom turunan blog_posts (content_text & reading_minutes) terisi otomatis oleh trigger.
const [derivedPost] = await asRole(
  "anon",
  "select content_text, reading_minutes from public.blog_posts where slug = 'berkemah-di-gunung'",
);
assert.equal(derivedPost.content_text, "Kegiatan berkemah");
assert.equal(derivedPost.reading_minutes, 1);

// Reorder lagu musik secara atomik lewat RPC (hanya service_role).
await db.exec(`
  insert into public.music_tracks (title, audio_url, storage_path, sort_order) values
    ('Lagu A', 'https://x/music/a.mp3', 'a.mp3', 0),
    ('Lagu B', 'https://x/music/b.mp3', 'b.mp3', 1);`);
const [{ id: trackBId }] = await rows("select id from public.music_tracks where storage_path = 'b.mp3'");
await rejects("anon", `select public.reorder_music_track('${trackBId}', -1::smallint)`, /permission denied/);
const [reordered] = await asRole(
  "service_role",
  "select public.reorder_music_track($1, -1::smallint) as ok",
  [trackBId],
);
assert.equal(reordered.ok, true);
const trackOrder = await rows("select title, sort_order from public.music_tracks order by sort_order asc");
assert.deepEqual(
  trackOrder,
  [
    { title: "Lagu B", sort_order: 0 },
    { title: "Lagu A", sort_order: 1 },
  ],
  "urutan lagu bertukar secara atomik",
);

// Agenda & album: anon hanya melihat yang terbit, tanpa kolom internal.
await db.exec(`
  insert into public.events (title, starts_at) values ('Study Tour', now() + interval '3 days');
  insert into public.events (title, starts_at, is_published) values ('Rahasia', now() + interval '1 day', false);
  insert into public.albums (slug, title, event_id)
    select 'study-tour', 'Study Tour', id from public.events where title = 'Study Tour';
  update public.media set album_id = (select id from public.albums where slug = 'study-tour');`);
const events = await asRole("anon", "select title from public.events order by starts_at");
assert.deepEqual(events.map((r) => r.title), ["Study Tour"]);
await rejects("anon", "select created_by from public.events", /permission denied/);
await rejects("anon", "select ip_address from public.media", /permission denied/);
await rejects("anon", "select password_hash from public.admins", /permission denied/);
await rejects("anon", "truncate public.admins", /permission denied/);
await assert.rejects(
  rows("insert into public.notifications (title, url) values ('Uji', 'javascript:alert(1)')"),
  /notifications_url_safe_check/,
);
await assert.rejects(
  rows("insert into public.events (title, starts_at, url) values ('Uji', now(), 'data:text/html,1')"),
  /events_url_safe_check/,
);
await assert.rejects(
  rows("insert into public.push_subscriptions (visitor_id, endpoint, p256dh, auth) values ('v', 'http://127.0.0.1/x', 'k', 'a')"),
  /push_subscriptions_endpoint_https_check/,
);
const albums = await asRole("anon", "select slug, media_count from public.album_summaries()");
assert.deepEqual(albums.map((r) => [r.slug, Number(r.media_count)]), [["study-tour", 2]]);
const studySearch = await asRole("anon", "select kind, title from public.search_site('Study', 5)");
assert.deepEqual(studySearch.map((r) => [r.kind, r.title]), [
  ["album", "Study Tour"],
  ["event", "Study Tour"],
]);
const secretSearch = await asRole("anon", "select kind from public.search_site('Rahasia', 5)");
assert.deepEqual(secretSearch, [], "agenda tidak terbit tidak muncul di pencarian");
await assert.rejects(
  rows("insert into public.events (title, starts_at, ends_at) values ('x', now(), now() - interval '1 hour')"),
  /events_time_order/,
);

// Carousel: slide ikut visibilitas pin induk; satu objek hanya satu slot lintas tabel.
const constants = await readFile("src/lib/constants.ts", "utf8");
const mediaPerPost = Number(constants.match(/mediaPerPost:\s*(\d+)/)?.[1]);
assert.ok(mediaPerPost > 1, "UPLOAD_LIMITS.mediaPerPost tidak ditemukan");
const slidePositionMax = Number(
  schema.match(/position smallint not null check \(position between 1 and (\d+)\)/)?.[1],
);
assert.equal(slidePositionMax, mediaPerPost - 1, "posisi media_slides harus sampai mediaPerPost - 1");
const slideInsert = (position, type, url, mime = null, parent = "https://x/media/a.jpg") =>
  `insert into public.media_slides (media_id, position, type, url, mime_type)
   select id, ${position}, '${type}', '${url}', ${mime ? `'${mime}'` : "null"}
   from public.media where url = '${parent}'`;
await db.exec(`
  ${slideInsert(1, "video", "https://x/media/a-2.mp4", "video/mp4")};
  ${slideInsert(1, "photo", "https://x/media/c-2.jpg", null, "https://x/media/c.jpg")};`);
const slides = await asRole("anon", "select url, position from public.media_slides order by url");
assert.deepEqual(slides, [{ url: "https://x/media/a-2.mp4", position: 1 }], "slide pin pending tidak boleh terbaca anon");
await rejects("anon", slideInsert(2, "photo", "https://x/media/anon.jpg"), /row-level security|permission denied/);
await assert.rejects(rows(slideInsert(2, "photo", "https://x/media/b.jpg")), /already referenced/);
await assert.rejects(
  rows("insert into public.media (type, url) values ('video', 'https://x/media/a-2.mp4')"),
  /already referenced/,
);
await assert.rejects(
  rows("update public.media set url = 'https://x/media/c-2.jpg' where url = 'https://x/media/b.jpg'"),
  /already referenced/,
);
await assert.rejects(rows(slideInsert(1, "photo", "https://x/media/a-dup.jpg")), /media_slides_position_unique/);
await assert.rejects(rows(slideInsert(mediaPerPost, "photo", "https://x/media/a-10.jpg")), /check constraint/);
await assert.rejects(
  rows(slideInsert(2, "photo", "https://x/media/a-3.jpg", "video/mp4")),
  /media_slides_mime_type_matches_type/,
);
await assert.rejects(
  rows("insert into public.media (type, url, mime_type) values ('photo', 'https://x/media/m.jpg', 'video/mp4')"),
  /media_mime_type_matches_type/,
);
await db.exec("delete from public.media where url = 'https://x/media/c.jpg'");
const [{ orphanSlides }] = await rows(
  "select count(*)::int as \"orphanSlides\" from public.media_slides where url = 'https://x/media/c-2.jpg'",
);
assert.equal(orphanSlides, 0, "hapus pin menghapus slide-nya");

// Edit postingan: susunan item + detail diganti atomik, optimistic lock pada URL lama.
const [{ id: carouselId }] = await rows("select id from public.media where url = 'https://x/media/a.jpg'");
const item = (type, url, mime = null) => ({ type, url, mime_type: mime, width: 4, height: 3 });
const details = (extra = {}) => ({
  title: "Kemah Bakti", category: null, caption: "Api unggun", uploader_name: null,
  allow_comments: true, album_id: null, is_pinned: false, created_at: null, ...extra,
});
const updatePost = (expected, items, extra) =>
  rows("select public.update_media_post($1, $2, $3::jsonb, $4::jsonb) as ok", [
    carouselId, expected, items === null ? null : JSON.stringify(items), JSON.stringify(details(extra)),
  ]);
const carousel = async () => {
  const [cover] = await rows("select type, url from public.media where id = $1", [carouselId]);
  const rest = await rows("select url from public.media_slides where media_id = $1 order by position", [carouselId]);
  return [cover.type, cover.url, ...rest.map((r) => r.url)];
};
const original = ["https://x/media/a.jpg", "https://x/media/a-2.mp4"];
const [stale] = await updatePost(["https://x/media/old.jpg"], [item("photo", "https://x/media/a.jpg")], { title: "Basi" });
assert.equal(stale.ok, false, "susunan basi ditolak");
assert.deepEqual(await carousel(), ["photo", ...original]);
assert.equal((await rows("select title from public.media where id = $1", [carouselId]))[0].title, "Kemah Bakti", "detail ikut ditolak");
const [swapped] = await updatePost(
  original,
  [item("video", "https://x/media/a-2.mp4", "video/mp4"), item("photo", "https://x/media/a.jpg"), item("photo", "https://x/media/a-3.jpg")],
  { caption: "Api unggun malam", is_pinned: true },
);
assert.equal(swapped.ok, true);
assert.deepEqual(
  await carousel(),
  ["video", "https://x/media/a-2.mp4", "https://x/media/a.jpg", "https://x/media/a-3.jpg"],
  "slide bisa menjadi sampul dan item baru ditambahkan",
);
const [saved] = await rows("select caption, is_pinned from public.media where id = $1", [carouselId]);
assert.deepEqual(saved, { caption: "Api unggun malam", is_pinned: true }, "detail tersimpan bersama susunan");
await updatePost(
  ["https://x/media/a-2.mp4", "https://x/media/a.jpg", "https://x/media/a-3.jpg"],
  [item("photo", "https://x/media/a.jpg"), item("video", "https://x/media/a-2.mp4", "video/mp4")],
);
assert.deepEqual(await carousel(), ["photo", ...original], "item dihapus");
const [textOnly] = await updatePost(original, null, { title: "Kemah Bakti 2024" });
assert.equal(textOnly.ok, true);
assert.deepEqual(await carousel(), ["photo", ...original], "items null = susunan tidak disentuh");
await db.exec(`update public.media set status = 'pending' where id = '${carouselId}'`);
await updatePost(original, null, { is_pinned: true });
assert.equal((await rows("select is_pinned from public.media where id = $1", [carouselId]))[0].is_pinned, false, "pin belum terbit tidak bisa jadi sorotan");
await db.exec(`update public.media set status = 'approved', title = 'Kemah Bakti' where id = '${carouselId}'`);
await assert.rejects(updatePost(original, []), /media items required/);
await assert.rejects(
  updatePost(original, [item("photo", "https://x/media/b.jpg")]),
  /already referenced|media_url_unique_idx/,
  "objek milik pin lain tidak bisa dipinjam",
);
assert.deepEqual(await carousel(), ["photo", ...original], "gagal = tidak berubah");
await rejects("anon", `select public.update_media_post('${carouselId}', '{}', null, '{}')`, /permission denied/);

// Referensi gambar artikel (untuk pembersihan storage).
const inUse = await asRole(
  "service_role",
  "select * from public.blog_asset_paths_in_use(array['in-abc.webp', 'in-zzz.webp'])",
);
assert.deepEqual(inUse.map((r) => Object.values(r)[0]), ["in-abc.webp"]);
await rejects("anon", "select * from public.blog_asset_paths_in_use(array['x'])", /permission denied/);

// Retensi data: IP/perangkat kedaluwarsa dihapus/dianonimkan.
await db.exec(`
  insert into public.visitors (visitor_id, ip_address, user_agent, notifications_enabled, last_seen_at) values
    ('old-off', '1.1.1.1', 'UA', false, now() - interval '200 days'),
    ('old-on', '2.2.2.2', 'UA', true, now() - interval '200 days'),
    ('new', '3.3.3.3', 'UA', false, now());
  select public.apply_data_retention(180);`);
const visitors = await rows("select visitor_id, ip_address from public.visitors order by visitor_id");
assert.deepEqual(visitors, [
  { visitor_id: "new", ip_address: "3.3.3.3" },
  { visitor_id: "old-on", ip_address: null },
]);
await rejects("anon", "select public.apply_data_retention(180)", /permission denied/);

// Retensi push: info perangkat lama dianonimkan; langganan lama tanpa pengunjung dihapus.
await db.exec(`
  insert into public.push_subscriptions (visitor_id, endpoint, p256dh, auth, user_agent, created_at) values
    ('old-on', 'https://push.example/a', 'k', 'a', 'UA', now() - interval '200 days'),
    ('gone', 'https://push.example/b', 'k', 'a', 'UA', now() - interval '200 days'),
    ('new', 'https://push.example/c', 'k', 'a', 'UA', now());
  select public.apply_data_retention(180);`);
const subscriptions = await rows(
  "select endpoint, user_agent from public.push_subscriptions order by endpoint",
);
assert.deepEqual(subscriptions, [
  { endpoint: "https://push.example/a", user_agent: null },
  { endpoint: "https://push.example/c", user_agent: "UA" },
]);
await assert.rejects(rows("select public.apply_data_retention(1)"), /invalid retention days/);

// Hapus album tidak menghapus media.
await db.exec("delete from public.albums where slug = 'study-tour'");
const [{ total, unlinked }] = await rows(
  "select count(*)::int as total, count(*) filter (where album_id is null)::int as unlinked from public.media",
);
assert.equal(total, unlinked);

// Reaksi emoji cepat: RLS tertutup bagi anon, agregasi publik lewat RPC, toggle atomik.
const [{ id: publishedPostId }] = await rows(
  "select id from public.blog_posts where slug = 'berkemah-di-gunung'",
);
const [{ id: draftPostId }] = await rows(
  "select id from public.blog_posts where slug = 'draft-kemah'",
);
await rejects("anon", "select * from public.content_reactions", /permission denied/);
await rejects(
  "anon",
  `select * from public.toggle_content_reaction('media', '${carouselId}', 'v1', 'fire')`,
  /permission denied/,
);
const [reactOn] = await asRole(
  "service_role",
  "select active, total::int as total from public.toggle_content_reaction('media', $1, 'v1', 'fire')",
  [carouselId],
);
assert.deepEqual(reactOn, { active: true, total: 1 });
const [reactOn2] = await asRole(
  "service_role",
  "select active, total::int as total from public.toggle_content_reaction('media', $1, 'v2', 'fire')",
  [carouselId],
);
assert.deepEqual(reactOn2, { active: true, total: 2 });
const [reactOff] = await asRole(
  "service_role",
  "select active, total::int as total from public.toggle_content_reaction('media', $1, 'v1', 'fire')",
  [carouselId],
);
assert.deepEqual(reactOff, { active: false, total: 1 });
const anonCounts = await asRole(
  "anon",
  "select emoji, total::int as total from public.get_reaction_counts('media', $1)",
  [carouselId],
);
assert.deepEqual(anonCounts, [{ emoji: "fire", total: 1 }]);
const [blogReact] = await asRole(
  "service_role",
  "select active, total::int as total from public.toggle_content_reaction('blog', $1, 'v1', 'clap')",
  [publishedPostId],
);
assert.deepEqual(blogReact, { active: true, total: 1 });
const draftReact = await asRole(
  "service_role",
  "select * from public.toggle_content_reaction('blog', $1, 'v1', 'heart')",
  [draftPostId],
);
assert.deepEqual(draftReact, [], "draf tidak bisa direaksikan");

// Upgrade label hero: chip yang dulu ditebak dari identitas disalin SEKALI ke
// hero_badge saat kolomnya dibuat; setelah itu pilihan admin tidak ditimpa.
const heroBadge = async () =>
  (await rows("select hero_badge from public.site_settings where id = 1"))[0].hero_badge;
const upgradeFromLegacy = async (values) => {
  await db.exec("alter table public.site_settings drop column hero_badge");
  await db.query(
    `update public.site_settings
     set site_name = $1, site_alternate_name = $2, hero_title = $3
     where id = 1`,
    values,
  );
  await db.exec(schema);
};
await upgradeFromLegacy(["Ruang Bersama", "RB", "Selamat datang"]);
assert.equal(await heroBadge(), "RB", "nama alternatif yang dulu tampil ikut disalin");
await db.exec("update public.site_settings set hero_badge = null where id = 1");
await db.exec(schema);
assert.equal(await heroBadge(), null, "label yang dikosongkan admin tidak diisi ulang");
await upgradeFromLegacy(["Ruang Bersama", "RB", "RB"]);
assert.equal(await heroBadge(), "Ruang Bersama", "judul = nama alternatif → chip nama website");
await upgradeFromLegacy(["Ruang Bersama", null, null]);
assert.equal(await heroBadge(), null, "judul kosong tanpa nama alternatif → tanpa chip");

// Filter dan paginasi galeri: satu-satunya potret berada setelah 600 sampul.
// Lebih dari 2.000 slide tambahan juga tidak boleh memotong daftar carousel.
await db.exec(`
  insert into public.media (title, type, url, category, status, width, height, created_at)
  select 'Kartu ' || i, 'photo', 'https://x/gallery/' || i, 'Galeri besar',
    'approved', 100, case when i = 601 then 107 else 80 end, now() - i * interval '1 minute'
  from generate_series(1, 601) i;
  insert into public.media (title, type, url, category, status, width, height, is_pinned) values
    ('Video 100% (uji)', 'video', 'https://x/gallery/video', 'Galeri besar', 'approved', 100, 106, true),
    ('Tertunda', 'photo', 'https://x/gallery/pending', 'Galeri besar', 'pending', 100, 200, false);
  insert into public.media_slides (media_id, position, type, url)
  select m.id, pos, 'photo', m.url || '/' || pos
  from public.media m cross join generate_series(1, 4) pos
  where m.category = 'Galeri besar' and m.type = 'photo';
`);
async function galleryPage(aspect, offset = 0, query = null, type = null) {
  const [{ page }] = await asRole("anon",
    "select public.gallery_media_page(24, $1, null, $2, 'Galeri besar', $3, $4) as page",
    [offset, type, query, aspect],
  );
  return page;
}
const portrait = await galleryPage("portrait");
assert.equal(portrait.total, 1);
assert.equal(portrait.items[0].title, "Kartu 601");
assert.equal(portrait.items[0].slide_count, 5);
for (const field of ["ip_address", "reviewed_by", "reviewed_at"]) {
  assert.ok(!(field in portrait.items[0]), `Kolom privat ${field} ikut tampil di galeri`);
}
const lastSlides = await galleryPage("carousel", 600);
assert.equal(lastSlides.total, 601);
assert.deepEqual(lastSlides.items.map((m) => m.id), [portrait.items[0].id]);
assert.equal((await galleryPage("landscape")).total, 600);
const firstPage = await galleryPage("all");
assert.equal(firstPage.items.length, 24);
assert.equal(firstPage.items[0].is_pinned, true);
assert.equal(firstPage.photoTotal, 601);
assert.equal(firstPage.videoTotal, 1);
assert.equal((await galleryPage("all", 0, "100% (UJI)", "video")).total, 1);
assert.equal((await galleryPage("all", 0, "%", "photo")).total, 0);
assert.deepEqual(await galleryPage("portrait", 24), { ...portrait, items: [] });

// <lastmod> sitemap: pin mencatat kapan isinya berubah, bukan kapan disematkan.
const OLD_UPDATED_AT = "2020-01-01T00:00:00.000Z";
const [lastmodPin] = await rows(
  "insert into public.media (type, title, url, status) values ('photo', 'Lastmod', 'https://x/media/lastmod.jpg', 'approved') returning id, updated_at",
);
assert.ok(lastmodPin.updated_at, "media.updated_at terisi saat pin dibuat");
const pinUpdatedAt = async () =>
  new Date((await rows("select updated_at from public.media where id = $1", [lastmodPin.id]))[0].updated_at).toISOString();
await db.query("update public.media set updated_at = $2 where id = $1", [lastmodPin.id, OLD_UPDATED_AT]);
await db.query("update public.media set is_pinned = true where id = $1", [lastmodPin.id]);
assert.equal(await pinUpdatedAt(), OLD_UPDATED_AT, "menyematkan pin tidak mengubah tanggal pembaruan");
await db.query("update public.media set caption = 'Caption baru' where id = $1", [lastmodPin.id]);
assert.notEqual(await pinUpdatedAt(), OLD_UPDATED_AT, "mengubah caption memperbarui tanggal pembaruan");
const [anonLastmod] = await asRole("anon", "select updated_at from public.media where id = $1", [lastmodPin.id]);
assert.ok(anonLastmod?.updated_at, "anon dapat membaca media.updated_at untuk sitemap");

// Instalasi lama: kolom baru diisi dari tanggal unggah/moderasi, bukan waktu migrasi.
await db.exec(`
  drop trigger trg_media_updated on public.media;
  alter table public.media drop column updated_at;
`);
await db.query(
  "update public.media set created_at = '2025-03-01T00:00:00Z', reviewed_at = '2025-03-02T00:00:00Z' where id = $1",
  [lastmodPin.id],
);
await db.exec(schema);
assert.equal(await pinUpdatedAt(), "2025-03-02T00:00:00.000Z", "updated_at lama diisi dari reviewed_at");

// Musik Pin: lagu pustaka bisa di luar playlist, titik mulai dibatasi, dan
// menghapus lagu hanya melepas musik pin. Batas harus sama dengan konstanta app.
const pinMusicSource = await readFile("src/lib/music/pin-music.ts", "utf8");
const pinMusicMax = Number(/PIN_MUSIC_MAX_START_SECONDS = (\d+)/.exec(pinMusicSource)?.[1]);
assert.ok(
  schema.includes(`check (music_start_seconds between 0 and ${pinMusicMax})`),
  "batas titik mulai musik Pin di schema.sql sama dengan PIN_MUSIC_MAX_START_SECONDS",
);
const [pinTrack] = await rows(
  "insert into public.music_tracks (title, audio_url, storage_path, in_playlist) values ('Lagu Pin', 'https://x/music/pin.mp3', 'pin.mp3', false) returning id",
);
await db.query(
  "update public.media set music_track_id = $2, music_start_seconds = 45 where id = $1",
  [lastmodPin.id, pinTrack.id],
);
const [anonPinMusic] = await asRole(
  "anon",
  "select music_track_id, music_start_seconds from public.media where id = $1",
  [lastmodPin.id],
);
assert.deepEqual(anonPinMusic, { music_track_id: pinTrack.id, music_start_seconds: 45 });
const anonPinTrack = await asRole("anon", "select title, in_playlist from public.music_tracks where id = $1", [pinTrack.id]);
assert.deepEqual(anonPinTrack, [{ title: "Lagu Pin", in_playlist: false }], "lagu Pin aktif terbaca anon");
await assert.rejects(
  db.query("update public.media set music_start_seconds = $2 where id = $1", [lastmodPin.id, pinMusicMax + 1]),
  /media_music_start_range/,
);
await db.query("delete from public.music_tracks where id = $1", [pinTrack.id]);
const [releasedPin] = await rows("select music_track_id from public.media where id = $1", [lastmodPin.id]);
assert.equal(releasedPin.music_track_id, null, "menghapus lagu melepas musik pin tanpa menghapus pin");

// Lagu kiriman: privat dan terikat pada pinnya sampai disetujui, tidak ikut
// urutan playlist, dan terhapus bersama pin yang belum disetujui.
const CONTENT_HASH = "a".repeat(64);
const [songPin] = await rows(
  "insert into public.media (type, title, url, status) values ('photo', 'Pin berlagu', 'https://x/media/song-pin.jpg', 'pending') returning id",
);
const insertPendingTrack = (isActive) =>
  db.query(
    `insert into public.music_tracks
       (title, audio_url, storage_path, is_active, in_playlist, pending_media_id, content_hash)
     values ('Lagu Kiriman', 'https://x/music/kiriman.mp3', 'tracks/kiriman.mp3', $1, false, $2, $3)
     returning id`,
    [isActive, songPin.id, CONTENT_HASH],
  );
await assert.rejects(insertPendingTrack(true), /music_tracks_pending_hidden/, "lagu kiriman tidak boleh langsung tayang");
const pendingTrackId = (await insertPendingTrack(false)).rows[0].id;
await db.query("update public.media set music_track_id = $2 where id = $1", [songPin.id, pendingTrackId]);
assert.deepEqual(
  await asRole("anon", "select id from public.music_tracks where id = $1", [pendingTrackId]),
  [],
  "lagu kiriman tidak terbaca pengunjung",
);
await rejects("anon", "select pending_media_id from public.music_tracks", /permission denied/);
assert.deepEqual(
  await rows("select public.reorder_music_track($1, 1::smallint) as ok", [pendingTrackId]),
  [{ ok: false }],
  "lagu kiriman tidak ikut diurutkan",
);
await assert.rejects(
  db.query("update public.music_tracks set content_hash = 'bukan-hash' where id = $1", [pendingTrackId]),
  /music_tracks_content_hash_format/,
);
await db.query("delete from public.media where id = $1", [songPin.id]);
assert.deepEqual(
  await rows("select id from public.music_tracks where id = $1", [pendingTrackId]),
  [],
  "menghapus pin menghapus lagu kirimannya yang belum disetujui",
);
const publishedHash = await asRole("anon", "select content_hash from public.music_tracks limit 1");
assert.equal(publishedHash.length, 1, "sidik berkas lagu pustaka terbaca untuk mencegah unggahan ganda");

await db.close();
console.log("schema.sql idempoten dan lolos uji fungsi/RLS.");
