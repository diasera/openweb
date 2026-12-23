import type { MediaSlideRow, MemberRow, SiteSettingsRow } from "@/lib/db/rows";
import type { MediaSlide } from "@/lib/media/slides";
import { slugifyMemberName } from "@/lib/members/slug";
import { DEFAULT_SITE_CONFIG } from "@/lib/site-config";
import { plainText, readingTime } from "@/lib/utils/reading-time";
import type {
  PublicAlbum,
  PublicComment,
  PublicEvent,
  PublicMedia,
  PublicMessage,
  PublicNotification,
  PublicPost,
} from "../shapes";

/**
 * Data demo netral dipakai saat database belum dipasang supaya template
 * langsung hidup tanpa membawa identitas pemilik repository.
 */

const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();
const daysAgo = (d: number) => new Date(now - d * 86400_000).toISOString();
const daysAhead = (d: number, hour = 0) =>
  new Date(now + d * 86400_000 + hour * 3600_000).toISOString();
/** Instan yang sama setahun lalu — memberi isi demo untuk "Kenangan hari ini". */
const yearsAgo = (years: number) => {
  const date = new Date(now);
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return date.toISOString();
};

export const DEMO_SETTINGS: SiteSettingsRow = {
  id: 1,
  ...DEFAULT_SITE_CONFIG,
  site_alternate_name: "Komunitas Ruang Bersama",
  site_url: null,
  tagline: "Tumbuh bersama melalui cerita, karya, dan kebersamaan.",
  hero_badge: "Template komunitas open source",
  hero_title: "Cerita yang tumbuh bersama",
  hero_show_title: true,
  hero_subtitle: "Satu ruang untuk profil, kegiatan, karya, dan kenangan.",
  hero_image_url: "/demo/ruang-bersama.svg",
  hero_image_width: 1600,
  hero_image_height: 900,
  logo_url: null,
  favicon_url: null,
  seo_image_url: null,
  seo_indexing_enabled: true,
  theme: null,
  social: null,
  contact_email: null,
  contact_phone: null,
  contact_address: null,
  footer_text: "Dibuat untuk tumbuh bersama.",
  visi: "Menjadi ruang yang terbuka, kolaboratif, dan bermanfaat bagi seluruh anggota.",
  misi: [
    "Membangun komunikasi dan kolaborasi yang sehat.",
    "Memberi ruang bagi setiap anggota untuk berkarya.",
    "Menyelenggarakan kegiatan yang bermanfaat dan inklusif.",
    "Mendokumentasikan perjalanan serta pencapaian bersama.",
  ],
  google_site_verification: null,
  bing_site_verification: null,
  google_analytics_id: null,
  google_adsense_client_id: null,
  google_adsense_auto_ads: false,
  updated_at: daysAgo(1),
};

type DemoFile = readonly [name: string, width: number, height: number];

/** Ilustrasi dan video contoh di `public/demo/`, digambar khusus untuk template ini. */
const demoFile = ([name, width, height]: DemoFile) => ({
  url: `/demo/${name}`,
  mime_type: name.endsWith(".mp4") ? "video/mp4" : "image/svg+xml",
  width,
  height,
});

function member(
  id: string,
  name: string,
  nim: string,
  position: string,
  isPengurus: boolean,
  sort: number,
): MemberRow {
  return {
    id,
    slug: slugifyMemberName(name),
    previous_slugs: [],
    name,
    nim,
    position,
    is_pengurus: isPengurus,
    photo_url: `/demo/anggota-${sort + 1}.svg`,
    bio: null,
    sort_order: sort,
    created_at: daysAgo(30 - sort),
    updated_at: daysAgo(1),
  };
}

export const DEMO_MEMBERS: MemberRow[] = [
  member("m1", "Anggota Satu", "A-001", "Koordinator", true, 0),
  member("m2", "Anggota Dua", "A-002", "Wakil Koordinator", true, 1),
  member("m3", "Anggota Tiga", "A-003", "Sekretaris", true, 2),
  member("m4", "Anggota Empat", "A-004", "Bendahara", true, 3),
  member("m5", "Anggota Lima", "A-005", "Anggota", false, 4),
  member("m6", "Anggota Enam", "A-006", "Anggota", false, 5),
  member("m7", "Anggota Tujuh", "A-007", "Anggota", false, 6),
  member("m8", "Anggota Delapan", "A-008", "Anggota", false, 7),
  member("m9", "Anggota Sembilan", "A-009", "Anggota", false, 8),
  member("m10", "Anggota Sepuluh", "A-010", "Anggota", false, 9),
];

function media(
  id: string,
  type: "photo" | "video",
  title: string,
  caption: string,
  category: string,
  uploader: string,
  file: DemoFile,
  pinned = false,
  extra: Partial<PublicMedia> = {},
): PublicMedia {
  return {
    id,
    type,
    title,
    category,
    caption,
    uploader_name: uploader,
    status: "approved",
    is_pinned: pinned,
    allow_comments: true,
    source: "admin",
    ...demoFile(file),
    album_id: null,
    created_at: hoursAgo(3 + Number(id.replace(/\D/g, "")) * 2),
    ...extra,
  };
}

export const DEMO_MEDIA: PublicMedia[] = [
  media("g1", "photo", "Pertemuan perdana", "Dokumentasi pertemuan perdana anggota yang penuh semangat.", "Kegiatan", "Anggota Satu", ["pertemuan.svg", 900, 1200], true),
  media("g2", "photo", "Makan bersama", "Momen santai untuk saling mengenal dan berbagi cerita.", "Kebersamaan", "Anggota Dua", ["makan-bersama.svg", 1000, 1000], false, { album_id: "a2" }),
  media("g3", "video", "Lomba persahabatan", "Cuplikan kegiatan olahraga dan permainan antartim.", "Prestasi", "Anggota Tiga", ["lomba-persahabatan.mp4", 540, 900]),
  media("g4", "photo", "Lokakarya kreatif", "Belajar dan membuat karya baru bersama fasilitator.", "Edukasi", "Anggota Empat", ["lokakarya.svg", 1200, 900], false, { album_id: "a1" }),
  media("g5", "photo", "Apresiasi anggota", "Merayakan pencapaian dan kontribusi anggota.", "Apresiasi", "Admin", ["apresiasi.svg", 900, 1200]),
  media("g6", "video", "Kegiatan luar ruang", "Dua hari penuh tantangan, tawa, dan kerja sama tim.", "Cerita", "Anggota Enam", ["luar-ruang.mp4", 720, 720], false, { album_id: "a2" }),
  media("g7", "photo", "Aksi sosial", "Kegiatan berbagi dan memberi dampak bagi lingkungan sekitar.", "Sosial", "Anggota Tujuh", ["aksi-sosial.svg", 960, 1200]),
  media("g8", "photo", "Sesi berbagi", "Diskusi terbuka untuk bertukar pengalaman dan pengetahuan.", "Edukasi", "Anggota Delapan", ["sesi-berbagi.svg", 900, 1200], false, { album_id: "a1" }),
  media("g9", "photo", "Pelantikan pengurus", "Hari pertama kepengurusan resmi dimulai.", "Kegiatan", "Admin", ["pelantikan.svg", 960, 1200], false, { created_at: yearsAgo(1) }),
];

type DemoSlide = MediaSlide & Pick<MediaSlideRow, "media_id" | "position">;

/** Slide carousel demo: pin g1 dan g4 memperlihatkan unggahan multi-media. */
function slide(
  mediaId: string,
  position: number,
  type: "photo" | "video",
  file: DemoFile,
): DemoSlide {
  return { id: `${mediaId}-s${position}`, media_id: mediaId, position, type, ...demoFile(file) };
}

export const DEMO_MEDIA_SLIDES: DemoSlide[] = [
  slide("g1", 1, "photo", ["tanda-pengenal.svg", 900, 1200]),
  slide("g1", 2, "photo", ["tos.svg", 1000, 1000]),
  slide("g1", 3, "video", ["sapaan.mp4", 540, 960]),
  slide("g1", 4, "photo", ["papan-ide.svg", 960, 1200]),
  slide("g4", 1, "photo", ["palet.svg", 1200, 900]),
  slide("g4", 2, "photo", ["pameran.svg", 1200, 900]),
];

type DemoMessage = PublicMessage & { is_pinned: boolean };

function message(
  id: string,
  content: string,
  hours: number,
  likes: number,
  pinned = false,
): DemoMessage {
  return {
    id,
    content,
    likes,
    is_pinned: pinned,
    created_at: hoursAgo(hours),
  };
}

export const DEMO_MESSAGES: DemoMessage[] = [
  message(
    "p1",
    "Komunitas ini hangat sekali. Semoga terus kompak dan memberi dampak positif!",
    2,
    12,
    true,
  ),
  message(
    "p2",
    "Terima kasih sudah membuat ruang digital yang rapi dan mudah digunakan!",
    3,
    21,
    true,
  ),
  message("p3", "Kangen kumpul bareng.", 5, 4),
  message("p4", "Semoga kebersamaan kita selalu memberi cerita yang berkesan.", 6, 18),
  message("p5", "Kegiatan terakhir menyenangkan dan membuatku belajar hal baru.", 9, 7),
];

function post(
  id: string,
  title: string,
  slug: string,
  category: string,
  author: string,
  excerpt: string,
  html: string,
  tags: string[],
  days: number,
  cover: string,
): PublicPost {
  return {
    id,
    title,
    slug,
    excerpt,
    category,
    tags,
    content_html: html,
    content_text: plainText(html, Number.MAX_SAFE_INTEGER),
    reading_minutes: readingTime(html),
    cover_image_url: `/demo/${cover}`,
    status: "published",
    author_name: author,
    published_at: daysAgo(days),
    created_at: daysAgo(days + 1),
    updated_at: daysAgo(days),
  };
}

export const DEMO_POSTS: PublicPost[] = [
  post(
    "b1",
    "Rangkuman Pertemuan Perdana",
    "rangkuman-pertemuan-perdana",
    "Kegiatan",
    "Tim Konten",
    "Cerita lengkap pertemuan perdana anggota yang penuh semangat.",
    "<p>Pertemuan perdana berlangsung meriah. Kami berkenalan, menyusun struktur pengurus, dan merancang program bersama.</p><h2>Agenda utama</h2><p>Pembentukan divisi dan sesi berbagi harapan tiap anggota.</p>",
    ["komunitas", "kegiatan"],
    5,
    "papan-ide.svg",
  ),
  post(
    "b2",
    "Tips Menyiapkan Presentasi yang Jelas",
    "tips-menyiapkan-presentasi",
    "Panduan",
    "Tim Konten",
    "Lima langkah sederhana untuk menyampaikan ide dengan percaya diri.",
    "<p>Presentasi terasa lebih ringan ketika pesan utamanya jelas.</p><h2>1. Tentukan tujuan</h2><p>Pilih satu ide utama yang ingin diingat audiens.</p><h2>2. Berlatih</h2><p>Ulang beberapa kali dan minta masukan.</p>",
    ["panduan", "komunikasi"],
    8,
    "sesi-berbagi.svg",
  ),
  post(
    "b3",
    "Catatan dari Kegiatan Luar Ruang",
    "catatan-kegiatan-luar-ruang",
    "Cerita",
    "Anggota Enam",
    "Dua hari penuh tawa, tantangan, dan kerja sama.",
    "<p>Kegiatan luar ruang benar-benar mempererat kami. Dari permainan tim sampai sesi refleksi, semuanya berkesan.</p>",
    ["cerita", "kebersamaan"],
    12,
    "luar-ruang.svg",
  ),
  post(
    "b4",
    "Kenapa Bergabung dengan Komunitas?",
    "kenapa-bergabung-dengan-komunitas",
    "Opini",
    "Anggota Satu",
    "Refleksi singkat tentang relasi, proses belajar, dan kontribusi.",
    "<p>Bergabung dengan komunitas bukan sekadar menambah relasi, tetapi juga kesempatan untuk bertumbuh, berbagi, dan memberi dampak.</p>",
    ["opini", "komunitas"],
    15,
    "tos.svg",
  ),
];

type DemoComment = PublicComment & { media_id: string };

function comment(
  id: string,
  mediaId: string,
  name: string,
  content: string,
  hours: number,
): DemoComment {
  return { id, media_id: mediaId, author_name: name, content, created_at: hoursAgo(hours) };
}

export const DEMO_COMMENTS: DemoComment[] = [
  comment("c1", "g1", "Pengunjung 1", "Seru sekali acaranya!", 1),
  comment("c2", "g1", "Pengunjung 2", "Semoga ada kegiatan seperti ini lagi.", 1),
  comment("c3", "g1", "Pengunjung 3", "Kompak terus semuanya!", 20),
  comment("c4", "g6", "Pengunjung 4", "Tantangannya seru dan berkesan.", 3),
  comment("c5", "g6", "Pengunjung 5", "Salah satu momen terbaik!", 3),
];

function event(
  id: string,
  title: string,
  startsAt: string,
  endsAt: string | null,
  location: string,
  description: string,
): PublicEvent {
  return {
    id,
    title,
    description,
    location,
    url: null,
    starts_at: startsAt,
    ends_at: endsAt,
    is_published: true,
    created_at: daysAgo(7),
    updated_at: daysAgo(1),
  };
}

export const DEMO_EVENTS: PublicEvent[] = [
  event("e1", "Rapat anggota bulanan", daysAhead(2, 11), daysAhead(2, 13), "Ruang serbaguna", "Evaluasi program dan rencana kegiatan bulan depan."),
  event("e2", "Kegiatan luar ruang", daysAhead(12, 1), daysAhead(12, 9), "Bumi perkemahan", "Satu hari penuh kegiatan tim, permainan, dan api unggun."),
  event("e3", "Lokakarya kreatif", daysAgo(20), null, "Studio bersama", "Belajar membuat karya baru bersama fasilitator."),
];

function album(
  id: string,
  slug: string,
  title: string,
  description: string,
  eventId: string | null,
  days: number,
): PublicAlbum {
  return {
    id,
    slug,
    previous_slugs: [],
    title,
    description,
    event_id: eventId,
    created_at: daysAgo(days),
    updated_at: daysAgo(days),
  };
}

export const DEMO_ALBUMS: PublicAlbum[] = [
  album("a1", "lokakarya-kreatif", "Lokakarya kreatif", "Dokumentasi lokakarya bersama fasilitator.", "e3", 19),
  album("a2", "kebersamaan", "Kebersamaan", "Momen santai, makan bersama, dan cerita di luar agenda resmi.", null, 30),
];

export const DEMO_NOTIFICATIONS: PublicNotification[] = [
  {
    id: "n1",
    title: "Rapat anggota bulanan dalam 2 hari",
    body: "Simpan jadwal ke kalender dan siapkan masukan program untuk bulan depan.",
    url: "/agenda",
    created_at: hoursAgo(4),
  },
  {
    id: "n2",
    title: "Album Lokakarya Kreatif sudah terbit",
    body: "Lihat dokumentasi lengkap foto dan cerita kegiatan terbaru di galeri.",
    url: "/album/lokakarya-kreatif",
    created_at: daysAgo(3),
  },
  {
    id: "n3",
    title: "Kilas Balik komunitas tersedia",
    body: "Telusuri rangkuman momen, karya, dan lagu terfavorit sepanjang perjalanan bersama.",
    url: "/kilas-balik",
    created_at: daysAgo(12),
  },
];
