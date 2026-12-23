-- Struktur dasar: tipe, tabel, constraint, indeks, dan isi awal.
--
-- Berkas di folder ini dijalankan berurutan dan hanya sekali. Setelah dirilis,
-- isinya tidak pernah diubah; perubahan berikutnya selalu berupa berkas baru.
-- Fungsi pemicu, hak akses, dan bucket ada di database/definitions karena
-- boleh ditulis ulang kapan saja.

-- ---- Tipe -----------------------------------------------------------------

create type public.media_status as enum ('pending', 'approved', 'rejected');
create type public.media_type as enum ('photo', 'video');
create type public.media_source as enum ('public', 'admin');
create type public.post_status as enum ('draft', 'published', 'archived');
create type public.admin_role as enum ('owner', 'admin');

-- ---- Aturan yang dipakai constraint ---------------------------------------
-- Fungsi di bagian ini ikut menentukan data mana yang sah, jadi ikut berversi:
-- mengubahnya berarti memeriksa ulang isi tabel lewat migrasi baru.

-- Tujuan publik (notifikasi dan agenda): path internal absolut, atau HTTPS
-- tanpa userinfo, port khusus, maupun karakter kontrol.
create function public.is_safe_notification_url(p_url text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select p_url is null
    or (
      char_length(p_url) <= 500
      and p_url !~ '[[:cntrl:]]'
      and (
        p_url ~ '^/($|[^/\\])'
        or p_url ~ '^https://[a-zA-Z0-9.-]+([/?#].*|$)'
      )
    );
$$;

-- Segmen /profil/* milik halaman kelola; sama dengan ADMIN_MANAGED_PATHS.
create function public.member_reserved_slugs()
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  select array[
    'admin', 'agenda', 'anggota', 'blog', 'login', 'media',
    'music', 'pengunjung', 'pesan', 'ringkasan', 'setting', 'setup'
  ]::text[];
$$;

create function public.member_slug_is_reserved(candidate text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(trim(coalesce(candidate, ''))) = any(public.member_reserved_slugs());
$$;

-- Satu daftar MIME per jenis media untuk sampul dan slide.
create function public.media_mime_matches_type(p_type public.media_type, p_mime text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_mime is null
    or (
      p_type = 'photo' and p_mime in (
        'image/jpeg', 'image/png', 'image/apng', 'image/webp', 'image/gif',
        'image/avif'
      )
    )
    or (
      p_type = 'video' and p_mime in (
        'video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp'
      )
    );
$$;

-- ---- Pengaturan situs (satu baris) ----------------------------------------

create table public.site_settings (
  id integer primary key default 1 check (id = 1),
  site_name text not null default 'Ruang Bersama',
  site_alternate_name text,
  site_url text,
  site_type text not null default 'community',
  locale text not null default 'id-ID',
  description text,
  tagline text,
  content_labels jsonb not null default '{"memberSingular":"anggota","memberPlural":"anggota","memberIdentifier":"Nomor identitas","memberCoreGroup":"Pengurus"}'::jsonb,
  -- Tujuan tab ke-4 bilah navigasi (APP_TAB_SLOTS).
  nav_tab text not null default 'blog'
    constraint site_settings_nav_tab_check check (nav_tab in ('blog', 'agenda', 'album', 'anggota')),
  hero_badge text,
  hero_title text,
  hero_show_title boolean not null default true,
  hero_subtitle text,
  hero_image_url text,
  hero_image_width integer,
  hero_image_height integer,
  logo_url text,
  favicon_url text,
  seo_image_url text,
  seo_indexing_enabled boolean not null default true,
  theme jsonb,
  social jsonb,
  contact_email text,
  contact_phone text,
  contact_address text,
  footer_text text,
  visi text,
  misi text[],
  google_site_verification text,
  bing_site_verification text,
  google_analytics_id text,
  google_adsense_client_id text,
  google_adsense_auto_ads boolean not null default false,
  updated_at timestamptz not null default now(),
  -- Ukuran foto utama lengkap, atau tidak ada sama sekali.
  constraint site_settings_hero_image_dimensions_check check (
    (hero_image_width is null and hero_image_height is null)
    or (
      hero_image_url is not null
      and hero_image_width is not null
      and hero_image_height is not null
      and hero_image_width between 1 and 20000
      and hero_image_height between 1 and 20000
    )
  )
);

-- ---- Pengelola ------------------------------------------------------------

create table public.admins (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text not null,
  password_hash text not null,
  role public.admin_role not null default 'admin',
  permissions jsonb not null default '{}'::jsonb,
  avatar_url text,
  is_active boolean not null default true,
  -- Naik otomatis saat sandi diganti atau akun dinonaktifkan; sesi lama ditolak.
  session_version integer not null default 1,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  constraint admins_username_lowercase_check check (
    username = lower(btrim(username)) and char_length(username) > 0
  )
);
create unique index admins_username_lower_idx on public.admins (lower(username));
-- Pemilik situs selalu satu, walau dua pendaftaran datang bersamaan.
create unique index admins_single_owner_idx on public.admins (role) where role = 'owner';

-- ---- Anggota --------------------------------------------------------------

create table public.members (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  -- Alamat profil lama tetap dialihkan setelah nama diganti.
  previous_slugs text[] not null default '{}',
  name text not null,
  nim text,
  position text,
  is_pengurus boolean not null default false,
  photo_url text,
  bio text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_slug_canonical_check check (
    slug = trim(slug)
    and slug = lower(slug)
    and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and not public.member_slug_is_reserved(slug)
  )
);
create unique index members_slug_unique_idx on public.members (slug);
create index members_sort_idx on public.members (sort_order, created_at);

-- ---- Agenda dan album -----------------------------------------------------

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text,
  location text,
  url text constraint events_url_safe_check check (public.is_safe_notification_url(url)),
  starts_at timestamptz not null,
  ends_at timestamptz,
  is_published boolean not null default true,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_time_order check (ends_at is null or ends_at >= starts_at)
);
create index events_published_starts_idx on public.events (is_published, starts_at);

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  previous_slugs text[] not null default '{}',
  title text not null check (char_length(title) between 1 and 120),
  description text,
  event_id uuid references public.events (id) on delete set null,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index albums_event_idx on public.albums (event_id, created_at desc) where event_id is not null;

-- ---- Pin: media, slide, dan musik -----------------------------------------
-- Satu baris `media` adalah satu Pin sekaligus foto sampulnya. Item ke-2 dan
-- seterusnya ada di `media_slides`.

create table public.media (
  id uuid primary key default gen_random_uuid(),
  type public.media_type not null,
  title text,
  category text,
  url text not null,
  mime_type text,
  caption text,
  uploader_name text,
  status public.media_status not null default 'pending',
  is_pinned boolean not null default false,
  allow_comments boolean not null default true,
  source public.media_source not null default 'public',
  width integer,
  height integer,
  ip_address text,
  reviewed_by uuid references public.admins (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  album_id uuid references public.albums (id) on delete set null,
  music_track_id uuid,
  -- Titik mulai lagu dalam detik; batasnya PIN_MUSIC_MAX_START_SECONDS.
  music_start_seconds integer not null default 0
    constraint media_music_start_range check (music_start_seconds between 0 and 3600),
  -- Tanggal perubahan isi (bukan sorotan) untuk sitemap.
  updated_at timestamptz not null default now(),
  constraint media_mime_type_matches_type check (public.media_mime_matches_type(type, mime_type))
);
create index media_status_idx on public.media (status, created_at desc);
create index media_approved_pin_created_idx
  on public.media (is_pinned desc, created_at desc) where status = 'approved';
create index media_pinned_idx on public.media (is_pinned) where is_pinned;
create index media_album_idx on public.media (album_id, created_at desc) where album_id is not null;
create index media_music_track_idx on public.media (music_track_id) where music_track_id is not null;
-- Satu berkas unggahan hanya bisa menjadi satu Pin.
create unique index media_url_unique_idx on public.media (url);

create table public.media_slides (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.media (id) on delete cascade,
  -- Batasnya UPLOAD_LIMITS.mediaPerPost - 1.
  position smallint not null check (position between 1 and 9),
  type public.media_type not null,
  url text not null,
  mime_type text,
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  constraint media_slides_position_unique unique (media_id, position),
  constraint media_slides_mime_type_matches_type check (public.media_mime_matches_type(type, mime_type))
);
create unique index media_slides_url_unique_idx on public.media_slides (url);

create table public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text,
  audio_url text not null,
  mime_type text constraint music_tracks_mime_type_check check (
    mime_type is null or mime_type in (
      'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/webm',
      'audio/flac', 'audio/wav'
    )
  ),
  storage_path text not null unique,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- false = hanya dipakai Pin, tidak ikut playlist latar situs.
  in_playlist boolean not null default true,
  -- Terisi = lagu kiriman yang masih menunggu persetujuan bersama Pin-nya.
  pending_media_id uuid references public.media (id) on delete cascade,
  -- SHA-256 berkas, supaya berkas yang sama cukup disimpan sekali.
  content_hash text constraint music_tracks_content_hash_format check (
    content_hash is null or content_hash ~ '^[0-9a-f]{64}$'
  ),
  constraint music_tracks_pending_hidden check (pending_media_id is null or not is_active)
);
create index music_tracks_active_sort_idx on public.music_tracks (is_active, sort_order, created_at);
create unique index music_tracks_pending_media_idx
  on public.music_tracks (pending_media_id) where pending_media_id is not null;
create index music_tracks_content_hash_idx
  on public.music_tracks (content_hash) where content_hash is not null;

-- Menghapus lagu dari pustaka hanya melepas musiknya, bukan menghapus Pin.
alter table public.media
  add constraint media_music_track_id_fkey
  foreign key (music_track_id) references public.music_tracks (id) on delete set null;

-- ---- Artikel --------------------------------------------------------------

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  previous_slugs text[] not null default '{}',
  excerpt text,
  category text,
  tags text[],
  content_html text not null default '',
  -- Teks polos dan lama baca dihitung pemicu dari content_html.
  content_text text not null default '',
  reading_minutes smallint not null default 1 check (reading_minutes >= 1),
  content_json jsonb,
  cover_image_url text,
  status public.post_status not null default 'draft',
  author_id uuid references public.admins (id) on delete set null,
  author_name text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index blog_status_idx on public.blog_posts (status, published_at desc);
create index blog_posts_tags_gin_idx on public.blog_posts using gin (tags);

-- ---- Interaksi pengunjung -------------------------------------------------

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references public.media (id) on delete cascade,
  author_name text,
  content text not null,
  ip_address text,
  user_agent text,
  device jsonb,
  created_at timestamptz not null default now()
);
create index comments_media_idx on public.comments (media_id, created_at);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  ip_address text,
  user_agent text,
  device jsonb,
  likes integer not null default 0,
  is_read boolean not null default false,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_created_idx on public.messages (created_at desc);
create index messages_pin_created_idx on public.messages (is_pinned desc, created_at desc);
create index messages_pinned_idx on public.messages (created_at desc) where is_pinned;

-- Satu suka per pengunjung per pesan.
create table public.message_likes (
  message_id uuid not null references public.messages (id) on delete cascade,
  visitor_id text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, visitor_id)
);

create table public.content_reactions (
  id uuid primary key default gen_random_uuid(),
  media_id uuid references public.media (id) on delete cascade,
  blog_post_id uuid references public.blog_posts (id) on delete cascade,
  visitor_id text not null,
  emoji text not null check (emoji in ('heart', 'fire', 'clap', 'laugh', 'wow')),
  created_at timestamptz not null default now(),
  constraint content_reactions_target_check check (num_nonnulls(media_id, blog_post_id) = 1)
);
create unique index content_reactions_media_uniq
  on public.content_reactions (media_id, visitor_id, emoji) where media_id is not null;
create unique index content_reactions_blog_uniq
  on public.content_reactions (blog_post_id, visitor_id, emoji) where blog_post_id is not null;
create index content_reactions_media_idx
  on public.content_reactions (media_id) where media_id is not null;
create index content_reactions_blog_idx
  on public.content_reactions (blog_post_id) where blog_post_id is not null;

create table public.member_mentions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  media_id uuid references public.media (id) on delete cascade,
  blog_post_id uuid references public.blog_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint member_mentions_one_target check (num_nonnulls(media_id, blog_post_id) = 1),
  unique (member_id, media_id),
  unique (member_id, blog_post_id)
);
create index member_mentions_member_idx on public.member_mentions (member_id, created_at desc);
create index member_mentions_media_idx
  on public.member_mentions (media_id) where media_id is not null;
create index member_mentions_blog_idx
  on public.member_mentions (blog_post_id) where blog_post_id is not null;

-- ---- Pengunjung dan notifikasi --------------------------------------------

create table public.visitors (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null unique,
  ip_address text,
  user_agent text,
  device jsonb,
  notifications_enabled boolean not null default false,
  visit_count integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index visitors_bell_idx
  on public.visitors (notifications_enabled) where notifications_enabled;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  url text constraint notifications_url_safe_check check (public.is_safe_notification_url(url)),
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now()
);
create index notifications_created_idx on public.notifications (created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_https_check check (
    char_length(endpoint) <= 500
    and endpoint ~ '^https://[a-zA-Z0-9.-]+/.+'
    and endpoint !~ '[[:cntrl:]]'
  )
);
create index push_subscriptions_visitor_idx on public.push_subscriptions (visitor_id);

-- ---- Perlindungan ---------------------------------------------------------

create table public.banned_ips (
  id uuid primary key default gen_random_uuid(),
  ip_address text not null unique,
  reason text,
  created_by uuid references public.admins (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  scope text not null,
  key_hash text not null,
  request_count integer not null default 0 check (request_count >= 0),
  reset_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (scope, key_hash)
);
create index rate_limits_reset_idx on public.rate_limits (reset_at);

-- ---- Pencarian ------------------------------------------------------------
-- Pencarian kata berbahasa Indonesia ("berkemah" menemukan "kemah").

create text search configuration public.app_search (copy = pg_catalog.indonesian);

create index members_search_gin_idx on public.members using gin (
  to_tsvector('public.app_search', name || ' ' || coalesce(position, '') || ' ' || coalesce(nim, ''))
);
create index media_search_gin_idx on public.media using gin (
  to_tsvector(
    'public.app_search',
    coalesce(title, '') || ' ' || coalesce(caption, '') || ' ' ||
    coalesce(category, '') || ' ' || coalesce(uploader_name, '')
  )
) where status = 'approved';
create index blog_posts_search_gin_idx on public.blog_posts using gin (
  (
    setweight(to_tsvector('public.app_search', title), 'A') ||
    setweight(to_tsvector('public.app_search', coalesce(excerpt, '')), 'B') ||
    setweight(to_tsvector('public.app_search', content_text), 'C')
  )
) where status = 'published';
create index albums_search_gin_idx on public.albums using gin (
  (
    setweight(to_tsvector('public.app_search', title), 'A') ||
    setweight(to_tsvector('public.app_search', coalesce(description, '')), 'B')
  )
);
create index events_search_gin_idx on public.events using gin (
  (
    setweight(to_tsvector('public.app_search', title), 'A') ||
    setweight(to_tsvector('public.app_search', coalesce(location, '')), 'B') ||
    setweight(to_tsvector('public.app_search', coalesce(description, '')), 'C')
  )
) where is_published = true;

-- ---- Isi awal -------------------------------------------------------------

insert into public.site_settings (id, site_name, description, tagline)
values (
  1,
  'Ruang Bersama',
  'Ruang digital untuk profil, kegiatan, karya, artikel, dan informasi terbaru.',
  'Tumbuh bersama melalui cerita dan karya.'
);
