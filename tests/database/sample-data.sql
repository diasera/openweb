-- Data fiktif untuk uji database. Setiap tabel terisi, termasuk isi yang belum
-- terbit, relasi melingkar Pin dan lagunya, serta karakter yang mudah rusak
-- saat disalin: kutip, garis miring terbalik, baris baru, emoji, dan mikrodetik.

insert into public.admins (id, name, username, password_hash, role, permissions, created_at) values
  ('00000000-0000-4000-8000-000000000001', 'Pemilik Contoh', 'pemilik', '$scrypt$contoh$1', 'owner', '{}', '2025-01-02 03:04:05.678901+00'),
  ('00000000-0000-4000-8000-000000000002', 'Pengelola Contoh', 'pengelola', '$scrypt$contoh$2', 'admin', '{"media": true, "setting": false}', '2025-01-03 03:04:05+00');

update public.site_settings set
  site_name = 'Kelas "Contoh"',
  description = E'Baris satu\nBaris dua\tbertab dan garis miring \\ terbalik',
  misi = array['Satu', 'Dua, dengan koma', 'Tiga "berkutip"', E'Empat\nberbaris'],
  theme = '{"primary": "0 122 255", "accent": "255 45 85"}',
  social = '{"x": "https://contoh.id/x"}',
  hero_image_url = 'https://proyek.supabase.co/storage/v1/object/public/site/hero.jpg',
  hero_image_width = 2400, hero_image_height = 1350;

insert into public.members (id, slug, previous_slugs, name, nim, position, is_pengurus, photo_url, bio, sort_order) values
  ('10000000-0000-4000-8000-000000000001', 'anggota-satu', '{}', 'Anggota Satu', '0001', 'Ketua', true, 'https://proyek.supabase.co/storage/v1/object/public/members/satu.webp', 'Suka hujan 🌧️ & kopi', 1),
  ('10000000-0000-4000-8000-000000000002', 'anggota-dua', array['nama-lama', 'nama-lebih-lama'], 'Anggota Dua', null, null, false, null, null, 2);

insert into public.events (id, title, description, location, url, starts_at, ends_at, is_published, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'Kemah Contoh', 'Berkemah bersama', 'Lapangan', '/agenda', '2025-06-01 01:00:00+00', '2025-06-02 01:00:00+00', true, '00000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', 'Rapat Rahasia', null, null, 'https://contoh.id/rapat?a=1#b', '2025-07-01 01:00:00+00', null, false, null);

insert into public.albums (id, slug, title, description, event_id) values
  ('30000000-0000-4000-8000-000000000001', 'kemah', 'Album Kemah', 'Foto kemah', '20000000-0000-4000-8000-000000000001');

insert into public.music_tracks (id, title, artist, audio_url, mime_type, storage_path, duration_seconds, is_active, in_playlist, content_hash) values
  ('40000000-0000-4000-8000-000000000001', 'Lagu Terbit', 'Penyanyi', 'https://proyek.supabase.co/storage/v1/object/public/music/tracks/a.mp3', 'audio/mpeg', 'tracks/a.mp3', 201, true, true, repeat('a', 64)),
  ('40000000-0000-4000-8000-000000000002', 'Lagu Menunggu', null, 'https://proyek.supabase.co/storage/v1/object/public/music-inbox/tracks/b.mp3', 'audio/mpeg', 'music-inbox/tracks/b.mp3', 90, false, false, null);

insert into public.media (id, type, title, category, url, mime_type, caption, uploader_name, status, is_pinned, source, width, height, ip_address, album_id, music_track_id, music_start_seconds, created_at) values
  ('50000000-0000-4000-8000-000000000001', 'photo', 'Pagi di "tenda"', 'Kemah', 'https://proyek.supabase.co/storage/v1/object/public/media/public/a.jpg', 'image/jpeg', E'Baris satu\nbaris dua 🏕️', 'Tamu', 'approved', true, 'public', 4000, 3000, '203.0.113.7', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 12, '2025-06-01 02:03:04.123456+00'),
  ('50000000-0000-4000-8000-000000000002', 'video', null, null, 'https://proyek.supabase.co/storage/v1/object/public/media-inbox/public/b.mp4', 'video/mp4', null, null, 'pending', false, 'public', null, null, '203.0.113.8', null, '40000000-0000-4000-8000-000000000002', 0, '2025-06-01 02:03:04.1+00'),
  ('50000000-0000-4000-8000-000000000003', 'photo', 'Ditolak', null, 'https://proyek.supabase.co/storage/v1/object/public/media-inbox/public/c.png', 'image/png', null, null, 'rejected', false, 'public', null, null, null, null, null, 0, '2025-06-01 02:03:05+00');

-- Lingkaran: Pin menunjuk lagunya, lagu yang menunggu menunjuk Pin-nya.
update public.music_tracks set pending_media_id = '50000000-0000-4000-8000-000000000002'
  where id = '40000000-0000-4000-8000-000000000002';

insert into public.media_slides (id, media_id, position, type, url, mime_type, width, height) values
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 1, 'photo', 'https://proyek.supabase.co/storage/v1/object/public/media/public/a-1.jpg', 'image/jpeg', 1200, 1600),
  ('60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', 1, 'photo', 'https://proyek.supabase.co/storage/v1/object/public/media-inbox/public/b-1.jpg', 'image/jpeg', null, null);

insert into public.blog_posts (id, title, slug, previous_slugs, excerpt, tags, content_html, content_json, cover_image_url, status, author_id, author_name, published_at) values
  ('70000000-0000-4000-8000-000000000001', 'Artikel Terbit', 'artikel-terbit', array['judul-lama'], 'Ringkasan', array['kelas', 'kemah'], '<p>Kami &amp; mereka <b>berkemah</b></p><img src="https://proyek.supabase.co/storage/v1/object/public/blog/isi.png">', '{"type": "doc", "content": [{"text": "Kami \"berkemah\""}]}', 'https://proyek.supabase.co/storage/v1/object/public/blog/sampul.jpg', 'published', '00000000-0000-4000-8000-000000000001', 'Pemilik Contoh', '2025-06-03 00:00:00+00'),
  ('70000000-0000-4000-8000-000000000002', 'Artikel Draf', 'artikel-draf', '{}', null, null, '<p>Belum selesai</p>', null, null, 'draft', null, null, null);

insert into public.comments (id, media_id, author_name, content, ip_address, user_agent, device) values
  ('80000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Tamu', 'Keren!', '203.0.113.9', 'Peramban/1.0', '{"os": "Contoh", "type": "mobile"}'),
  ('80000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', null, 'Belum boleh terlihat', '203.0.113.9', null, null);

insert into public.messages (id, content, ip_address, user_agent, device, likes, is_pinned) values
  ('90000000-0000-4000-8000-000000000001', E'Halo ''semua''\\n bukan baris baru', '203.0.113.10', 'Peramban/1.0', '{"type": "desktop"}', 1, true);
insert into public.message_likes (message_id, visitor_id) values
  ('90000000-0000-4000-8000-000000000001', 'pengunjung-1');

insert into public.content_reactions (media_id, blog_post_id, visitor_id, emoji) values
  ('50000000-0000-4000-8000-000000000001', null, 'pengunjung-1', 'heart'),
  ('50000000-0000-4000-8000-000000000002', null, 'pengunjung-1', 'wow'),
  (null, '70000000-0000-4000-8000-000000000001', 'pengunjung-1', 'fire'),
  (null, '70000000-0000-4000-8000-000000000002', 'pengunjung-1', 'clap');

insert into public.member_mentions (member_id, media_id, blog_post_id) values
  ('10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', null),
  ('10000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', null),
  ('10000000-0000-4000-8000-000000000001', null, '70000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002', null, '70000000-0000-4000-8000-000000000002');

insert into public.visitors (visitor_id, ip_address, user_agent, device, notifications_enabled, visit_count) values
  ('pengunjung-1', '203.0.113.10', 'Peramban/1.0', '{"browser": "Contoh"}', true, 7),
  ('pengunjung-2', null, null, null, false, 1);
insert into public.notifications (title, body, url, created_by) values
  ('Kabar', 'Isi kabar', '/galeri', '00000000-0000-4000-8000-000000000001'),
  ('Tanpa tautan', null, null, null);
insert into public.push_subscriptions (visitor_id, endpoint, p256dh, auth) values
  ('pengunjung-1', 'https://push.contoh.id/kirim/abc', 'kunci', 'rahasia');

insert into public.banned_ips (ip_address, reason, created_by) values
  ('203.0.113.66', 'Spam', '00000000-0000-4000-8000-000000000001');
insert into public.rate_limits (scope, key_hash, request_count, reset_at) values
  ('komentar', repeat('b', 64), 3, '2025-06-01 00:10:00+00');
