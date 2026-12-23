-- Bucket penyimpanan foto, video, dan lagu. Dilewati bila databasenya tidak
-- punya Supabase Storage (misalnya database uji).
--
-- `media-inbox` dan `music-inbox` privat: kiriman pengunjung mendarat di sana
-- dan baru dipindah ke bucket publik setelah disetujui. Batas ukuran mengikuti
-- UPLOAD_LIMITS di src/lib/constants.ts.

do $$
declare
  photos constant text[] := array[
    'image/jpeg', 'image/pjpeg', 'image/png', 'image/apng',
    'image/webp', 'image/gif', 'image/avif', 'image/avif-sequence'
  ];
  videos constant text[] := array[
    'video/mp4', 'video/x-m4v', 'video/webm', 'video/quicktime',
    'video/3gpp', 'video/3gpp2'
  ];
  songs constant text[] := array[
    'audio/mpeg', 'audio/mp3', 'audio/x-mpeg',
    'audio/mp4', 'audio/x-m4a', 'audio/mp4a-latm',
    'audio/aac', 'audio/x-aac', 'audio/aacp',
    'audio/ogg', 'audio/opus', 'audio/vorbis', 'application/ogg',
    'audio/webm', 'audio/flac', 'audio/x-flac',
    'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/x-pn-wav'
  ];
begin
  if to_regclass('storage.buckets') is null then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('media', 'media', true, 52428800, photos || videos),
    ('media-inbox', 'media-inbox', false, 52428800, photos || videos),
    ('music', 'music', true, 52428800, songs),
    ('music-inbox', 'music-inbox', false, 10485760, songs),
    ('members', 'members', true, 52428800, photos),
    ('blog', 'blog', true, 52428800, photos),
    ('site', 'site', true, 52428800, photos)
  on conflict (id) do update set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
end;
$$;
