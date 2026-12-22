<div align="center">

# <img src="./docs/brand/ruang-bersama.svg" alt="" width="104" height="104" /><br />Ruang Bersama

**Platform web komunitas sumber terbuka**<br />
Kelola anggota, galeri, blog, dan agenda dari satu panel tanpa menulis kode.

[![CI](https://github.com/diasera/openweb/actions/workflows/ci.yml/badge.svg)](https://github.com/diasera/openweb/actions/workflows/ci.yml)
[![Versi](https://img.shields.io/github/package-json/v/diasera/openweb?label=versi&color=ff2d55)](./CHANGELOG.md)
[![Lisensi MIT](https://img.shields.io/github/license/diasera/openweb?label=lisensi&color=007aff)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22.12%20(24%20LTS)-339933?logo=nodedotjs&logoColor=white)](./.nvmrc)
[![PR Welcome](https://img.shields.io/badge/PR-welcome-34c759)](./.github/CONTRIBUTING.md)

[**Lihat Demo Langsung ↗**](https://mbsc.my.id) ·
[**Mulai Cepat**](#-mulai-cepat) ·
[**Deploy**](#-deploy-ke-vercel) ·
[**Arsitektur**](./docs/ARCHITECTURE.md) ·
[**Laporkan Bug**](https://github.com/diasera/openweb/issues/new?template=bug_report.yml) ·
[**Usulkan Fitur**](https://github.com/diasera/openweb/issues/new?template=feature_request.yml)

</div>

---

| Mode Terang | Mode Gelap |
| :---: | :---: |
| ![Pratinjau Mode Terang Ruang Bersama](./docs/screenshots/preview-light.webp) | ![Pratinjau Mode Gelap Ruang Bersama](./docs/screenshots/preview-dark.webp) |

**Ruang Bersama** dirancang untuk kelas kuliah, sekolah, himpunan, komunitas hobi, organisasi, hingga portofolio kolektif. Antarmukanya memadukan susunan galeri masonry & carousel foto dengan material **Liquid Glass optik**, ruang **3D/4D interaktif**, serta fisika gerak pegas elastis (Kapsul Atas adaptif, Split Capsule Tab Bar dengan tetesan pembesar & cubitan jeli, *View Transitions*, dan tema adaptif terang/gelap).

> *Proyek sumber terbuka independen berlisensi MIT.*

---

## ✨ Mengapa Ruang Bersama?

| Fitur | Apa yang kamu dapatkan |
| :--- | :--- |
| 🎨 **Mesin Tema OKLCH & 5 Preset Atmosfer** | Pilih 1-klik dari 5 gaya visual (*Liquid Spatial*, *Editorial Paper*, *Midnight Botanical* OLED, *Studio Neo-Bento*, *Tactile Zine*) plus warna merek kustom dengan perhitungan kontras ganda **WCAG 2.2 AA & APCA (`Lc`)** otomatis. |
| 🖼️ **Galeri Masonry, Ruang 3D & Theater Lightbox** | **Halaman Pin imersif** (foto selebar layar, latar dari cahaya foto, geser antar-Pin, unduh foto), unggahan publik ber-moderasi hingga **10 foto/video per pin**, editor foto non-destruktif (crop, filter, konversi HEIC/HEIF otomatis), **tag anggota** dengan saran dari caption, **musik Pin** dari pustaka lagu atau unggahan sendiri yang menyala otomatis dari titik mulainya, mode **Galeri Spasial 3D**, *Theater Lightbox* layar penuh (*ambient glow*, *pinch/wheel zoom*), filter bentuk & kepadatan grid, serta *Kenangan hari ini*. |
| 🧭 **Kapsul Atas, Pencarian Cepat `⌘K` & Musik** | Satu pusat kendali untuk navigasi cepat, pencarian instan lintas konten (`⌘K` / `/` dengan navigasi panah keyboard & filter jenis), *aktivitas langsung* hitung mundur agenda & **siaran pengumuman terbaru**, serta pemutar musik berantrean dengan dukungan **MediaSession** OS. Bilah navigasi bawah memuat **tab ke-4 pilihan admin** (Blog, Agenda, Album, atau Anggota) dengan tombol Buat di tengah. |
| ✍️ **Blog Editorial & Editor TipTap v3** | Dilengkapi **Daftar Isi otomatis**, pita progres baca bebas JS, blok sorotan **Callout** (*Catatan*, *Tips*, *Penting*, *Perhatian*), tombol salin blok kode, *Lightbox* ilustrasi, **reaksi emoji cepat**, serta *mention* dua arah ke profil anggota. |
| 📅 **Agenda & Album Slideshow** | Ubin tanggal interaktif, lencana status waktu nyata (*Berlangsung*, *Besok*, *H-N*), hitung mundur *flip-clock*, tautan peta lokasi, ekspor **Kalender Perangkat (`.ics`)** & kalender daring, serta penjelajah **Album** dengan pencarian, filter bentuk, dan **Slideshow** layar penuh. |
| ✨ **Komunitas: Pesan Anonim 4D, Kartu ID 3D & Kilas Balik** | **Panggung Pesan Anonim 4D** (kartu melayang 3D balik 180°, momentum lempar, giroskop, & equalizer Songfess), **Kartu Anggota Digital 3D** dengan **QR Code offline**, halaman **Kilas Balik (`/kilas-balik`)** per tahun lengkap dengan grafik 12 bulan, **Reaksi Emoji Cepat** di Pin & Blog, mode **Buku Angkatan**, *Heatmap* aktivitas interaktif, serta generator **Kartu Story `9:16` (`1080×1920` PNG)**. |
| 📱 **PWA & Web Share Target** | Dapat dipasang ke layar utama, menerima kiriman foto/video langsung dari menu **Bagikan** galeri perangkat ke komposer pin, dan mendukung notifikasi **Web Push (VAPID)**. |
| 🛡️ **Keamanan Berlapis Sejak Awal** | Row Level Security (RLS) ketat, karantina kiriman di bucket privat (`media-inbox` dan `music-inbox`), verifikasi *magic-bytes*, rate-limit atomik di Postgres, cookie sesi & pengunjung bertanda tangan HMAC, validasi domain Web Push, dan retensi privasi 180 hari. |
| 🧪 **Jalan Instan dengan Mode Demo** | Tanpa konfigurasi Supabase pun aplikasi langsung menyala memakai data demo — ideal untuk eksplorasi desain dan pengembangan UI lokal. |

---

## 🚀 Mulai cepat

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Storage-3fcf8e?logo=supabase&logoColor=white)](https://supabase.com)

**Persyaratan:** Node.js **24 LTS** (minimal `22.12+`, tersedia di `.nvmrc`) dan `npm` **11**.

```bash
git clone https://github.com/diasera/openweb.git
cd openweb
npm install
cp .env.local.example .env.local
npm run dev
```

> **Pengguna Windows PowerShell:** ganti baris salin env dengan `Copy-Item .env.local.example .env.local`.

Buka **<http://localhost:3000>**.
- Selama `.env.local` masih berisi nilai contoh, situs berjalan dalam **Mode Demo**.
- Begitu Supabase dihubungkan, membuka tab **Profil** pertama kali akan memandu pembuatan akun **Owner**.

---

## 🗄️ Menyiapkan Supabase

Untuk mengaktifkan penyimpanan database, unggahan media, dan panel admin:

1. Buat project baru di [Supabase](https://supabase.com/dashboard).
2. Buka **SQL Editor**, salin seluruh isi [`supabase/schema.sql`](./supabase/schema.sql), lalu klik **Run**.
   *(Skrip ini 100% idempoten: membuat tabel, indeks pencarian, bucket Storage, fungsi RPC, dan kebijakan RLS sekaligus — serta aman dijalankan ulang setiap kali kamu memperbarui versi aplikasi).*
3. Isi variabel di `.env.local` sesuai bagian [Environment](#-environment) di bawah.
4. Jalankan `npm run dev`, buka **Profil**, buat akun **Owner pertama**, lalu masuk ke **Pengaturan** untuk menyesuaikan seluruh identitas dan preset tema situs.

---

## 🔑 Environment

Salin `.env.local.example` ke `.env.local` lalu sesuaikan nilainya:

| Variabel | Wajib | Rahasia | Kegunaan |
| :--- | :---: | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya* | Tidak | URL project Supabase (`https://<ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya* | Tidak | Anon public key Supabase (dibatasi penuh oleh RLS). |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya* | **Ya** | Service role key khusus server untuk mutasi tervalidasi & signed upload. |
| `AUTH_SECRET` | Ya* | **Ya** | Kunci HMAC cookie sesi admin & token pengunjung (minimal 32 karakter acak, mis. `openssl rand -base64 32`). |
| `NEXT_PUBLIC_SITE_URL` | Opsional | Tidak | Fallback origin kanonis sebelum URL utama disimpan di menu Pengaturan SEO. |
| `NEXT_PUBLIC_SITE_TIME_ZONE` | Opsional | Tidak | Zona waktu IANA untuk agenda & *Kenangan hari ini* (bawaan: `Asia/Jakarta`). |
| `TRUSTED_PROXY` | Opsional | Tidak | Sumber header IP untuk *self-hosted* (`cloudflare` \| `x-real-ip` \| `x-forwarded-for`). Vercel terdeteksi otomatis; biarkan kosong bila ragu. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Opsional | Tidak | Kunci publik Web Push (`npx web-push generate-vapid-keys`). Tanpa ini, lonceng tetap bekerja *in-app*. |
| `VAPID_PRIVATE_KEY` | Opsional | **Ya** | Kunci privat Web Push untuk mengirim notifikasi ke perangkat pengunjung. |
| `VAPID_SUBJECT` | Opsional | Tidak | Kontak pengirim Web Push (mis. `mailto:admin@domainmu.id`). |

*\*Tanpa keempat variabel pertama, aplikasi tetap berjalan normal dalam Mode Demo (hanya-baca).*

---

## ☁️ Deploy ke Vercel

1. **Fork** repository ini ke akun GitHub-mu.
2. Siapkan project Supabase dan jalankan [`supabase/schema.sql`](./supabase/schema.sql).
3. Buka [vercel.com/new](https://vercel.com/new) dan impor repository hasil fork.
4. Tambahkan minimal `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `AUTH_SECRET` pada **Environment Variables**.
5. Klik **Deploy**, buka domain barumu → tab **Profil** untuk membuat akun Owner → **Pengaturan → SEO** untuk mengisi URL utama agar `/sitemap.xml`, `/robots.txt`, `/feed.xml`, `/feed.json`, dan kartu Open Graph memakai domain produksi.

**Self-hosted (Node.js / Docker / VPS):** jalankan `npm run build && npm run start` pada Node.js `>=22.12`. Jika berada di balik reverse proxy (Cloudflare/Nginx), atur `TRUSTED_PROXY` hanya bila proxy selalu menimpa header IP dari klien.

---

## 🧭 Struktur repository

Repository ini mengikuti **Pola Sarang Laba-Laba** — satu pusat logika melayani banyak fitur tanpa kode berulang. Penjelasan lengkap mengenai arsitektur modul, alur media, sistem motion, dan keamanan tersedia di **[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)**.

```text
.
├─ src/
│  ├─ proxy.ts                  # Proxy request Next.js (bypass pemotongan body untuk Server Action foto)
│  ├─ app/                      # App Router: halaman publik, area profil/admin, SEO endpoints, dan /api/*
│  ├─ components/
│  │  ├─ ui/                    # Primitif desain (Button, Card, MediaCarousel, MediaLightbox, Modal, Skeleton, ...)
│  │  ├─ motion/                # Sistem pegas CSS, SharedMorph (<ViewTransition>), efek 3D, dan RouteSkeleton
│  │  ├─ public/                # Shell publik, Kapsul Atas, pencarian cepat, Buku Angkatan, Songfess, TOC artikel
│  │  ├─ admin/                 # Kit komponen panel admin bersama & editor TipTap v3
│  │  ├─ media-editor/          # Editor foto non-destruktif (crop, rotasi, koreksi warna, filter)
│  │  ├─ auth/                  # Form login & setup owner pertama
│  │  └─ seo/                   # Komponen JSON-LD terstruktur
│  └─ lib/                      # Pusat logika per domain (theme OKLCH, site-config, story-card, blog, security, ...)
├─ supabase/
│  └─ schema.sql                # Skema database, bucket Storage, RPC, dan RLS (idempoten untuk instalasi & upgrade)
├─ scripts/                     # Skrip verifikasi otomatis (schema PGlite, format media, slug anggota, share target)
├─ docs/
│  ├─ ARCHITECTURE.md           # Dokumentasi mendalam arsitektur, keamanan, dan alur teknis
│  └─ screenshots/              # Cuplikan tampilan Mode Demo terang & gelap
└─ .github/                     # Workflow CI, panduan kontribusi, kebijakan keamanan, funding, dan template Issue/PR
```

---

## 🧪 Skrip & pemeriksaan kualitas

[CI](./.github/workflows/ci.yml) menjalankan lint, empat pemeriksaan `check:*`, tes unit, build, pemeriksaan tipe, dan audit dependensi produksi pada setiap push ke `main` dan setiap pull request. Perintah `dev`, `start`, dan `test:e2e` dijalankan terpisah.

| Perintah | Kegunaan |
| :--- | :--- |
| `npm run dev` | Menjalankan server pengembangan lokal di `http://localhost:3000`. |
| `npm run build` | Membangun bundel produksi Next.js (Turbopack + React Compiler). |
| `npm run start` | Menjalankan server produksi dari hasil `build`. |
| `npm run lint` | Memeriksa kualitas kode dengan ESLint. |
| `npm run typecheck` | Memeriksa tipe statis dengan TypeScript (`tsc --noEmit`). |
| `npm run check:member-slugs` | Menguji determinisme dan keunikan generator slug profil anggota. |
| `npm run check:media-formats` | Memastikan sinkronisasi registry MIME/ukuran media antara TypeScript dan `schema.sql`. |
| `npm run check:share-target` | Memastikan konstanta PWA Share Target selaras dengan `public/sw.js`. |
| `npm run check:schema` | Menjalankan `supabase/schema.sql` 2× di Postgres lokal (PGlite) serta menguji RPC & RLS. |
| `npm run test:unit` | Menjalankan seluruh unit test Vitest (keamanan, autentikasi, OKLCH, QR, optik & fisika Liquid Glass serta ruang 4D). |
| `npm run test:e2e` | Menjalankan uji E2E Playwright (rute publik, gestur Liquid Glass, panggung 3D/4D, dan audit WCAG 2.2 AA Terang & Gelap). |
| `npm run audit:prod` | Memeriksa celah keamanan pada dependensi produksi. |

---

## 🤝 Berkontribusi & Dukung Proyek

**Punya waktu lima menit?** Buka beranda di ponsel dan gulir ke **Sorotan galeri**. Matikan **Tampilan Spasial** di **Profil**, lalu coba lagi. [Panduan uji di perangkat sendiri](./.github/CONTRIBUTING.md#uji-tampilan-di-perangkat-sendiri) menjelaskan cara melaporkan jeda yang luput dari pengujian otomatis.

Kamu juga bisa memperbaiki dokumentasi, mengusulkan fitur, atau mengirim pull request. Ingin menjadi sponsor? Lihat [riwayat pengembangan](./CHANGELOG.md) dan [rangkaian pengujian](./.github/workflows/ci.yml) untuk menilai proyek ini.

- 📖 **[Panduan Berkontribusi (`CONTRIBUTING.md`)](./.github/CONTRIBUTING.md)** — alur kerja PR, aturan Pola Sarang Laba-Laba, dan format commit.
- 📐 **[Arsitektur Teknis (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)** — peta modul `src/lib/`, alur media, keamanan, dan keputusan desain.
- 📜 **[Kode Etik (`CODE_OF_CONDUCT.md`)](./.github/CODE_OF_CONDUCT.md)** — standar interaksi komunitas yang ramah dan inklusif.
- 🔒 **[Kebijakan Keamanan (`SECURITY.md`)](./.github/SECURITY.md)** — cara melaporkan celah keamanan secara privat.
- 🗂️ **[Riwayat Perubahan (`CHANGELOG.md`)](./CHANGELOG.md)** — catatan rilis per versi.

<a href="https://github.com/diasera/openweb/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=diasera/openweb" alt="Kontributor Ruang Bersama" />
</a>

---

## 📄 Lisensi & Kredit

Dirilis di bawah **[MIT License](./LICENSE)**. Daftar lengkap kredit, pembuat, tautan sumber resmi, lisensi pustaka pihak ketiga (termasuk Next.js, React, Tailwind CSS, Motion, Three.js, `@onlymoein/liquidglass`, TipTap, Lucide, Supabase, `heic-to`, `web-push`, dan Plus Jakarta Sans), serta pemberitahuan merek dagang dicantumkan di **[`THIRD_PARTY_NOTICES.md`](./.github/THIRD_PARTY_NOTICES.md)**.

> *Semua merek dagang layanan integrasi pihak ketiga yang disebut secara teknis adalah milik pemegang hak masing-masing. Proyek ini independen dan tidak berafiliasi maupun disponsori oleh pihak mana pun.*

<div align="center">

Dibuat dengan 💙 untuk komunitas Indonesia. Jika proyek ini bermanfaat, jangan lupa beri **⭐ Star** atau dukung pengembangannya melalui tombol **Sponsor** di GitHub!

</div>
