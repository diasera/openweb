-- Siapa boleh membaca dan menulis apa.
--
--  * web_reader dipakai halaman publik: hanya membaca, hanya kolom yang
--    disebut di sini, dan hanya baris yang sudah terbit. Kueri yang lupa
--    menyaring status tetap tidak bisa melihat isi yang belum terbit.
--  * web_writer dipakai aksi pengunjung yang sudah diperiksa server dan panel
--    kelola: boleh mengubah isi tabel, tetapi tidak strukturnya.
--
-- Hak masuk dan sandi kedua akun diatur scripts/database/migrate.mjs.

do $$
declare
  account text;
begin
  foreach account in array array['web_reader', 'web_writer'] loop
    if not exists (select 1 from pg_catalog.pg_roles where rolname = account) then
      execute format('create role %I nologin', account);
    end if;
  end loop;
end;
$$;

alter role web_reader set search_path = public;
alter role web_reader set timezone = 'UTC';
alter role web_reader set default_transaction_read_only = on;
alter role web_reader set statement_timeout = '8s';
alter role web_writer set search_path = public;
alter role web_writer set timezone = 'UTC';
alter role web_writer set statement_timeout = '20s';
alter role web_writer set lock_timeout = '8s';
alter role web_writer set idle_in_transaction_session_timeout = '15s';

grant usage on schema public to web_reader, web_writer;
-- Rahasia situs hanya untuk server. Halaman publik dan Data API tidak punya jalan ke sana.
grant usage on schema openweb to web_writer;
grant select, insert, update, delete on openweb.secrets to web_writer;
grant execute on function
  public.is_safe_notification_url(text),
  public.member_reserved_slugs(),
  public.member_slug_is_reserved(text),
  public.media_mime_matches_type(public.media_type, text),
  public.blog_html_to_plain_text(text)
  to web_writer;

-- Setiap tabel terkunci dulu; web_writer dibuka penuh, web_reader mulai dari nol.
do $$
declare
  item text;
  api_role text;
begin
  foreach item in array array[
    'site_settings', 'admins', 'members', 'events', 'albums', 'media', 'media_slides',
    'music_tracks', 'blog_posts', 'comments', 'messages', 'message_likes',
    'content_reactions', 'member_mentions', 'visitors', 'notifications',
    'push_subscriptions', 'banned_ips', 'rate_limits'
  ] loop
    execute format('alter table public.%I enable row level security', item);
    execute format('revoke all on public.%I from public, web_reader', item);
    execute format('grant select, insert, update, delete on public.%I to web_writer', item);
    execute format('drop policy if exists "server manages rows" on public.%I', item);
    execute format(
      'create policy "server manages rows" on public.%I for all to web_writer using (true) with check (true)',
      item
    );

    -- Peran Data API Supabase tidak dipakai lagi. Di database yang diadopsi dari
    -- versi lama, haknya dibiarkan sampai migrasi pelepasannya, supaya situs
    -- yang sedang tayang tetap berjalan selama pembaruan.
    if coalesce(current_setting('openweb.legacy_api', true), '') <> 'on' then
      for api_role in
        select rolname from pg_catalog.pg_roles
        where rolname in ('anon', 'authenticated', 'service_role')
      loop
        execute format('revoke all on public.%I from %I', item, api_role);
      end loop;
    end if;
  end loop;
end;
$$;

-- ---- Yang terbaca di halaman publik ---------------------------------------

grant select on public.site_settings, public.members, public.media_slides, public.member_mentions
  to web_reader;
grant select (
  id, type, title, category, url, mime_type, caption, uploader_name, status, is_pinned,
  allow_comments, source, width, height, album_id, music_track_id, music_start_seconds,
  created_at, updated_at
) on public.media to web_reader;
grant select (
  id, title, artist, audio_url, mime_type, duration_seconds, sort_order, is_active,
  in_playlist, content_hash, created_at, updated_at
) on public.music_tracks to web_reader;
grant select (
  id, title, slug, previous_slugs, excerpt, category, tags, content_html, content_text,
  reading_minutes, cover_image_url, status, author_name, published_at, created_at, updated_at
) on public.blog_posts to web_reader;
grant select (
  id, title, description, location, url, starts_at, ends_at, is_published, created_at, updated_at
) on public.events to web_reader;
grant select (
  id, slug, previous_slugs, title, description, event_id, created_at, updated_at
) on public.albums to web_reader;
grant select (id, media_id, author_name, content, created_at) on public.comments to web_reader;
grant select (id, content, likes, is_pinned, created_at) on public.messages to web_reader;
grant select (id, title, body, url, created_at) on public.notifications to web_reader;
-- Tanpa visitor_id: jumlah reaksi bisa dihitung, orangnya tidak bisa dilihat.
grant select (media_id, blog_post_id, emoji) on public.content_reactions to web_reader;

drop policy if exists "web reads settings" on public.site_settings;
create policy "web reads settings" on public.site_settings
  for select to web_reader using (true);

drop policy if exists "web reads members" on public.members;
create policy "web reads members" on public.members
  for select to web_reader using (true);

drop policy if exists "web reads approved media" on public.media;
create policy "web reads approved media" on public.media
  for select to web_reader using (status = 'approved');

-- Aturan di bawah membaca tabel induknya sebagai web_reader juga, jadi baris
-- yang induknya belum terbit otomatis ikut tersembunyi.
drop policy if exists "web reads visible slides" on public.media_slides;
create policy "web reads visible slides" on public.media_slides
  for select to web_reader using (
    exists (select 1 from public.media m where m.id = media_slides.media_id and m.status = 'approved')
  );

drop policy if exists "web reads visible comments" on public.comments;
create policy "web reads visible comments" on public.comments
  for select to web_reader using (
    exists (select 1 from public.media m where m.id = comments.media_id and m.status = 'approved')
  );

drop policy if exists "web reads active music" on public.music_tracks;
create policy "web reads active music" on public.music_tracks
  for select to web_reader using (is_active);

drop policy if exists "web reads published posts" on public.blog_posts;
create policy "web reads published posts" on public.blog_posts
  for select to web_reader using (status = 'published');

drop policy if exists "web reads published events" on public.events;
create policy "web reads published events" on public.events
  for select to web_reader using (is_published);

drop policy if exists "web reads albums" on public.albums;
create policy "web reads albums" on public.albums
  for select to web_reader using (true);

drop policy if exists "web reads messages" on public.messages;
create policy "web reads messages" on public.messages
  for select to web_reader using (true);

drop policy if exists "web reads notifications" on public.notifications;
create policy "web reads notifications" on public.notifications
  for select to web_reader using (true);

drop policy if exists "web reads visible mentions" on public.member_mentions;
create policy "web reads visible mentions" on public.member_mentions
  for select to web_reader using (
    exists (select 1 from public.media m where m.id = member_mentions.media_id and m.status = 'approved')
    or exists (
      select 1 from public.blog_posts p
      where p.id = member_mentions.blog_post_id and p.status = 'published'
    )
  );

drop policy if exists "web reads visible reactions" on public.content_reactions;
create policy "web reads visible reactions" on public.content_reactions
  for select to web_reader using (
    exists (select 1 from public.media m where m.id = content_reactions.media_id and m.status = 'approved')
    or exists (
      select 1 from public.blog_posts p
      where p.id = content_reactions.blog_post_id and p.status = 'published'
    )
  );
