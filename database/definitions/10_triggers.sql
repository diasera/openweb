-- Fungsi pemicu beserta pemicunya. Boleh dijalankan berulang kali: isi berkas
-- ini selalu menjadi definisi yang berlaku.

-- ---- Tanggal perubahan ----------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace trigger trg_site_settings_updated before update on public.site_settings
  for each row execute function public.set_updated_at();
create or replace trigger trg_members_updated before update on public.members
  for each row execute function public.set_updated_at();
create or replace trigger trg_events_updated before update on public.events
  for each row execute function public.set_updated_at();
create or replace trigger trg_albums_updated before update on public.albums
  for each row execute function public.set_updated_at();
create or replace trigger trg_music_tracks_updated before update on public.music_tracks
  for each row execute function public.set_updated_at();
create or replace trigger trg_blog_updated before update on public.blog_posts
  for each row execute function public.set_updated_at();
-- Menyorot Pin bukan perubahan isi, jadi tidak menggeser tanggalnya di sitemap.
create or replace trigger trg_media_updated before update on public.media
  for each row
  when (
    (old.title, old.caption, old.category, old.uploader_name, old.url, old.type,
      old.width, old.height, old.album_id, old.status, old.allow_comments, old.created_at,
      old.music_track_id, old.music_start_seconds)
    is distinct from
    (new.title, new.caption, new.category, new.uploader_name, new.url, new.type,
      new.width, new.height, new.album_id, new.status, new.allow_comments, new.created_at,
      new.music_track_id, new.music_start_seconds)
  )
  execute function public.set_updated_at();

-- ---- Sesi pengelola -------------------------------------------------------
-- Sandi baru, perubahan peran, atau akun yang dinonaktifkan menaikkan versi
-- sesi, jadi semua perangkat yang masih masuk langsung ditolak.

create or replace function public.bump_admin_session_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.password_hash is distinct from old.password_hash
    or new.role is distinct from old.role
    or (old.is_active and not new.is_active)
  then
    new.session_version := old.session_version + 1;
  end if;
  return new;
end;
$$;

create or replace trigger trg_admins_session_version before update on public.admins
  for each row execute function public.bump_admin_session_version();

-- ---- Satu berkas, satu tempat ---------------------------------------------
-- Indeks unik menjaga tiap tabel; pemicu ini menjaga sampul terhadap slide.
-- Kunci per alamat membuat dua penyimpanan bersamaan selalu bergantian.

create or replace function public.guard_media_object_url()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.url is not distinct from old.url then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.url, 0));
  if tg_table_name = 'media' then
    if exists (select 1 from public.media_slides where url = new.url) then
      raise exception using errcode = '23505', message = 'media object already referenced';
    end if;
  elsif exists (select 1 from public.media where url = new.url) then
    raise exception using errcode = '23505', message = 'media object already referenced';
  end if;
  return new;
end;
$$;

create or replace trigger trg_media_object_url before insert or update of url on public.media
  for each row execute function public.guard_media_object_url();
create or replace trigger trg_media_slides_object_url before insert or update of url on public.media_slides
  for each row execute function public.guard_media_object_url();

-- ---- Teks artikel ---------------------------------------------------------
-- Teks polos untuk pencarian dan perkiraan lama baca selalu mengikuti HTML-nya.

create or replace function public.blog_html_to_plain_text(p_html text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      replace(
        replace(
          replace(
            replace(
              replace(
                regexp_replace(coalesce(p_html, ''), '<[^>]*>', ' ', 'g'),
                '&nbsp;', ' '
              ),
              '&amp;', '&'
            ),
            '&quot;', '"'
          ),
          '&#39;', ''''
        ),
        '&apos;', ''''
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

create or replace function public.sync_blog_post_derived_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_words integer;
begin
  if tg_op = 'INSERT'
    or new.content_html is distinct from old.content_html
    or (new.content_html <> '' and coalesce(new.content_text, '') = '')
  then
    new.content_text := public.blog_html_to_plain_text(new.content_html);
    v_words := case
      when new.content_text = '' then 0
      else coalesce(array_length(regexp_split_to_array(new.content_text, '\s+'), 1), 0)
    end;
    new.reading_minutes := greatest(1, round(v_words / 200.0)::integer)::smallint;
  end if;
  return new;
end;
$$;

create or replace trigger trg_blog_derived_fields
  before insert or update of content_html, content_text, reading_minutes on public.blog_posts
  for each row execute function public.sync_blog_post_derived_fields();
