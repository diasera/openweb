import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, vi } from "vitest";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { readDb, writeDb } from "@/lib/db";
import { parseDatabaseUrl } from "@/lib/db/connection.mts";
import { readDatabaseFiles } from "../../scripts/database/files.mjs";
import { migrate } from "../../scripts/database/migrate.mjs";
import { SECRET_KEY, storage, storageFetch } from "../mocks/storage";
import { createProject, type Engine, OWNER_PASSWORD, type Project } from "./engines";
import { type Pooler, startPooler } from "./pooler";

export const STORAGE_URL = "https://proyek-contoh.supabase.co";

/** Id tetap: jenis barisnya, lalu nomornya. */
export const id = (kind: number, n: number) => `${kind}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const [MEMBER, EVENT, ALBUM, TRACK, PIN, ADMIN, POST] = [1, 2, 3, 4, 5, 6, 7].map(
  (kind) => (n: number) => id(kind, n),
);
export const file = (name: string) => `https://contoh.id/${name}`;
/** Berkas di bucket Storage; yang belum disetujui dibuka lewat tautan bertanda tangan. */
export const stored = (bucket: string, path: string) =>
  `${STORAGE_URL}/storage/v1/object/public/${bucket}/${path}`;
export const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

/**
 * Situs kecil yang isinya diketahui persis. Pin 1–6 tayang, 7 menunggu, 8
 * ditolak; album 1 memuat Pin 1, 2, 3, dan 7. Lagu 4 dikirim bersama Pin 7.
 */
const SITE = `
  insert into public.admins (id, name, username, password_hash, role, permissions, is_active, session_version, created_at) values
    ('${ADMIN(1)}', 'Admin Lama', 'lama', 'sandi-acak-1', 'admin', '{"media": true}', true, 3, now() - interval '9 days'),
    ('${ADMIN(2)}', 'Pemilik', 'pemilik', 'sandi-acak-2', 'owner', '{}', true, 1, now() - interval '2 days'),
    ('${ADMIN(3)}', 'Admin Nonaktif', 'nonaktif', 'sandi-acak-3', 'admin', '{}', false, 1, now());
  update public.site_settings set site_name = 'Situs Uji', misi = array['Satu', 'Dua'], theme = '{"primary": "1 2 3"}';

  insert into public.members (id, slug, previous_slugs, name, nim, position, sort_order) values
    ('${MEMBER(1)}', 'nadia-putri', array['nadia'], 'Nadia Putri', '0001', 'Ketua', 2),
    ('${MEMBER(2)}', 'raka-pratama', '{}', 'Raka Pratama', '0002', null, 1),
    ('${MEMBER(3)}', 'salsa', array['nadia', 'salsa-lama'], 'Salsa Amira', null, 'Sekretaris', 2);

  insert into public.events (id, title, description, location, starts_at, ends_at, is_published) values
    ('${EVENT(1)}', 'Rapat Besar', 'Membahas berkemah', 'Aula', now() + interval '5 days', null, true),
    ('${EVENT(2)}', 'Sedang Jalan', null, null, now() - interval '1 hour', now() + interval '1 hour', true),
    ('${EVENT(3)}', 'Tanpa Jam Selesai', null, null, now() - interval '30 minutes', null, true),
    ('${EVENT(4)}', 'Sudah Lama', null, null, now() - interval '9 days', null, true),
    ('${EVENT(5)}', 'Draf Rahasia', null, null, now() + interval '1 day', null, false);

  insert into public.albums (id, slug, previous_slugs, title, description, event_id, created_at) values
    ('${ALBUM(1)}', 'kemah', array['kemping'], 'Kemah Bersama', 'Foto kemah', '${EVENT(4)}', now() - interval '20 days'),
    ('${ALBUM(2)}', 'kosong', '{}', 'Album Kosong', null, '${EVENT(5)}', now() - interval '1 day'),
    ('${ALBUM(3)}', 'kemah-dua', '{}', 'Kemah Kedua', null, '${EVENT(4)}', now() - interval '2 days');

  insert into public.music_tracks (id, title, artist, audio_url, storage_path, duration_seconds, sort_order, is_active, in_playlist, content_hash) values
    ('${TRACK(1)}', 'Senja', 'Band Uji', '${file("senja.mp3")}', 'a', 60, 2, true, true, repeat('a', 64)),
    ('${TRACK(2)}', 'Aurora', null, '${file("aurora.mp3")}', 'b', 90, 1, true, false, null),
    ('${TRACK(3)}', 'Disembunyikan', null, '${file("diam.mp3")}', 'c', 30, 0, false, true, null);

  insert into public.media (id, type, title, category, caption, uploader_name, url, status, is_pinned, width, height, album_id, music_track_id, music_start_seconds, created_at) values
    ('${PIN(1)}', 'photo', 'Pagi di Tenda', 'Kemah', 'Berkemah di bukit', 'Nadia', '${file("1.jpg")}', 'approved', false, 1000, 1500, '${ALBUM(1)}', '${TRACK(1)}', 12, now() - interval '10 days'),
    ('${PIN(2)}', 'photo', null, 'kemah', null, 'Raka', '${file("2.jpg")}', 'approved', true, 1600, 900, '${ALBUM(1)}', '${TRACK(3)}', 0, now() - interval '9 days'),
    ('${PIN(3)}', 'video', 'Api Unggun', 'Malam', null, null, '${file("3.mp4")}', 'approved', false, null, null, '${ALBUM(1)}', null, 0, now() - interval '8 days'),
    ('${PIN(4)}', 'photo', '100% Asli_nya', 'Seni', null, null, '${file("4.jpg")}', 'approved', false, 1000, 1000, null, null, 0, now() - interval '7 days'),
    ('${PIN(5)}', 'photo', 'Empat Tahun Lalu', null, null, null, '${file("5.jpg")}', 'approved', false, 900, 1600, null, null, 0, now() - interval '4 years'),
    ('${PIN(6)}', 'photo', 'Selisih Tiga Hari', null, null, null, '${file("6.jpg")}', 'approved', false, 1000, 1000, null, null, 0, now() - interval '4 years 3 days'),
    ('${PIN(7)}', 'video', 'Kemah Menunggu', 'Rahasia', null, null, '${stored("media", "7.mp4")}', 'pending', true, null, null, '${ALBUM(1)}', null, 5, now()),
    ('${PIN(8)}', 'photo', 'Kemah Ditolak', 'Rahasia', null, null, '${stored("media", "8.jpg")}', 'rejected', false, null, null, null, null, 0, now() - interval '1 minute');
  update public.media set ip_address = '203.0.113.7' where id = '${PIN(7)}';
  insert into public.music_tracks (id, title, audio_url, storage_path, sort_order, is_active, in_playlist, pending_media_id) values
    ('${TRACK(4)}', 'Lagu Kiriman', '${stored("music", "kiriman.mp3")}', 'kiriman.mp3', 9, false, false, '${PIN(7)}');
  update public.media set music_track_id = '${TRACK(4)}' where id = '${PIN(7)}';
  insert into public.media_slides (media_id, position, type, url, width, height) values
    ('${PIN(1)}', 2, 'photo', '${file("1c.jpg")}', 800, 600),
    ('${PIN(1)}', 1, 'photo', '${file("1b.jpg")}', 600, 800),
    ('${PIN(7)}', 1, 'photo', '${stored("media", "7b.jpg")}', null, null);
  insert into public.comments (media_id, author_name, content, ip_address, created_at)
    select '${PIN(1)}', 'Tamu ' || n, 'Komentar ' || n, '203.0.113.1', now() - make_interval(mins => n)
    from generate_series(1, 130) as n;
  insert into public.comments (media_id, content, created_at) values
    ('${PIN(7)}', 'Tidak boleh terlihat', now() + interval '1 minute');

  insert into public.blog_posts (id, title, slug, previous_slugs, excerpt, category, tags, content_html, status, published_at) values
    ('${POST(1)}', 'Cerita Kemah', 'cerita-kemah', array['kisah'], 'Ringkasan', 'Cerita', array['kemah', 'alam'], '<p>Kami berkemah</p>', 'published', now() - interval '3 days'),
    ('${POST(2)}', 'Panduan', 'panduan', '{}', null, 'Tips', array['alam'], '<p>Siapkan tenda sebelum kemah</p>', 'published', now() - interval '1 day'),
    ('${POST(3)}', 'Draf Kemah', 'draf-kemah', array['kisah'], null, 'Rahasia', array['alam'], '<p>Belum</p>', 'draft', null);

  insert into public.member_mentions (member_id, media_id, blog_post_id) values
    ('${MEMBER(1)}', '${PIN(1)}', null), ('${MEMBER(1)}', '${PIN(3)}', null), ('${MEMBER(1)}', '${PIN(7)}', null),
    ('${MEMBER(2)}', '${PIN(1)}', null),
    ('${MEMBER(1)}', null, '${POST(1)}'), ('${MEMBER(1)}', null, '${POST(3)}');
  insert into public.content_reactions (media_id, blog_post_id, visitor_id, emoji) values
    ('${PIN(1)}', null, 'a', 'heart'), ('${PIN(1)}', null, 'b', 'heart'), ('${PIN(1)}', null, 'a', 'wow'),
    ('${PIN(7)}', null, 'a', 'heart'), (null, '${POST(1)}', 'a', 'clap'), (null, '${POST(3)}', 'a', 'clap');

  insert into public.messages (id, content, likes, is_pinned, ip_address, created_at) values
    ('${id(9, 1)}', 'Lama tapi disorot', 1, true, '203.0.113.2', now() - interval '9 days'),
    ('${id(9, 2)}', 'Terbaru', 5, false, null, now()),
    ('${id(9, 3)}', 'Kemarin', 0, false, null, now() - interval '1 day');
  insert into public.notifications (id, title, body, url, created_at) values
    ('${id(8, 1)}', 'Kabar Lama', null, null, now() - interval '30 days'),
    ('${id(8, 2)}', 'Kabar Baru', 'Isi', '/galeri', now() - interval '1 hour');

  insert into public.visitors (id, visitor_id, ip_address, device, notifications_enabled, visit_count, last_seen_at) values
    ('${id(8, 11)}', 'pengunjung-a', '203.0.113.7', '{"os": "Linux"}', true, 4, now() - interval '3 hours'),
    ('${id(8, 12)}', 'pengunjung-b', '203.0.113.7', '{"os": "Android"}', false, 2, now() - interval '1 hour'),
    ('${id(8, 13)}', 'pengunjung-c', null, null, true, 1, now() - interval '2 hours');
  insert into public.banned_ips (id, ip_address, reason, created_by, created_at) values
    ('${id(8, 21)}', '203.0.113.7', 'Spam', '${ADMIN(2)}', now() - interval '1 day'),
    ('${id(8, 22)}', '198.51.100.1', null, null, now());
  insert into public.push_subscriptions (visitor_id, endpoint, p256dh, auth) values
    ('pengunjung-a', 'https://push.contoh.id/1', 'kunci', 'rahasia'),
    ('pengunjung-c', 'https://push.contoh.id/2', 'kunci', 'rahasia');
`;

/** Berkas situs itu yang belum tayang: Pin 7, Pin 8, dan lagu kirimannya. */
function placeFiles(): void {
  storage.reset();
  storage.put(STORAGE_BUCKETS.mediaInbox, "7.mp4", "7b.jpg", "8.jpg");
  storage.put(STORAGE_BUCKETS.musicInbox, "kiriman.mp3");
}

/** Kembalikan isi situs seperti semula, termasuk pemicu yang dipasang `breakTable`. */
const RESET = `
  drop function if exists public.sengaja_gagal() cascade;
  do $$ begin
    execute (select 'truncate ' || string_agg(format('%I.%I', schemaname, tablename), ', ')
      from pg_tables where schemaname = 'public');
  end $$;
  insert into public.site_settings (id) values (1);
`;

/** Situs contoh dilihat dari sisi pemilik databasenya. */
export interface Site {
  /** Menyiapkan atau memeriksa isi database, tanpa memakai kode yang sedang diuji. */
  query<Row = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<Row[]>;
  /** Buat setiap perubahan pada sebuah tabel gagal, untuk menguji pembatalan. */
  breakTable(table: string): Promise<void>;
}

/**
 * Jalankan uji `suites` pada situs itu, lewat pooler dan layanan berkas seperti
 * server sungguhan.
 * `changing` = ujinya mengubah isi, jadi setiap uji mulai dari situs yang utuh.
 */
export function describeOnSite(
  engine: Engine,
  suites: (site: Site) => void,
  { changing = false } = {},
) {
  describe(`situs di ${engine.version}`, () => {
    let project: Project;
    let pooler: Pooler;
    let owner: Client;

    beforeAll(async () => {
      project = await createProject(engine);
      await migrate(project.session, { files: await readDatabaseFiles(), ownerPassword: OWNER_PASSWORD });
      await project.session.exec(SITE);
      pooler = await startPooler(project);
      vi.stubEnv("DATABASE_URL", pooler.url);
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", STORAGE_URL);
      vi.stubEnv("SUPABASE_SECRET_KEY", SECRET_KEY);
      vi.stubGlobal("fetch", storageFetch);
      placeFiles();
      owner = new Client(parseDatabaseUrl(pooler.url));
      await owner.connect();
    });
    if (changing) {
      beforeEach(async () => {
        placeFiles();
        await owner.query(RESET + SITE);
      });
    }
    afterAll(async () => {
      await Promise.all([owner.end(), readDb().destroy(), writeDb().destroy()]);
      await pooler.close();
      await project.close();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    });

    suites({
      query: async (sql, values) => (await owner.query(sql, values)).rows,
      breakTable: async (table) => {
        await owner.query(`
          create function public.sengaja_gagal() returns trigger language plpgsql
            as $$ begin raise exception 'sengaja gagal'; end $$;
          create trigger sengaja_gagal before insert or update or delete on public.${table}
            for each row execute function public.sengaja_gagal();
        `);
      },
    });
  });
}
