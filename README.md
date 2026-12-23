<div align="center">

# <img src="./docs/brand/ruang-bersama.svg" alt="" width="104" height="104" /><br />Ruang Bersama

**Platform web komunitas sumber terbuka**<br />
Kelola anggota, galeri, blog, dan agenda dari satu panel tanpa menulis kode.

[![CI](https://github.com/diasera/openweb/actions/workflows/ci.yml/badge.svg)](https://github.com/diasera/openweb/actions/workflows/ci.yml)
[![Versi](https://img.shields.io/github/package-json/v/diasera/openweb?label=versi&color=ff2d55)](./CHANGELOG.md)
[![Lisensi MIT](https://img.shields.io/github/license/diasera/openweb?label=lisensi&color=007aff)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D22.18%20(24%20LTS)-339933?logo=nodedotjs&logoColor=white)](./.nvmrc)
[![PR Welcome](https://img.shields.io/badge/PR-welcome-34c759)](./.github/CONTRIBUTING.md)

[**Lihat Demo Langsung ↗**](https://mbsc.my.id) ·
[**Mulai Cepat**](#-mulai-cepat) ·
[**Deploy**](#%EF%B8%8F-deploy-ke-vercel) ·
[**Pengaturan**](./docs/CONFIGURATION.md) ·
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
| 🛡️ **Keamanan Berlapis Sejak Awal** | Row Level Security (RLS) ketat dengan akun database terpisah untuk halaman publik, karantina kiriman di bucket privat (`media-inbox` dan `music-inbox`), verifikasi *magic-bytes*, rate-limit atomik di Postgres, cookie sesi & pengunjung bertanda tangan HMAC, validasi domain Web Push, dan retensi privasi 180 hari. |
| 🧪 **Jalan Instan dengan Mode Demo** | Tanpa konfigurasi Supabase pun aplikasi langsung menyala memakai data demo — ideal untuk eksplorasi desain dan pengembangan UI lokal. |

---

## 🚀 Mulai cepat

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Storage-3fcf8e?logo=supabase&logoColor=white)](https://supabase.com)

**Persyaratan:** Node.js **24 LTS** (minimal `22.18`, tersedia di `.nvmrc`) dan `npm` **11**.

```bash
git clone https://github.com/diasera/openweb.git
cd openweb
npm install
npm run dev
```

Buka **<http://localhost:3000>**. Tanpa pengaturan apa pun, situsnya langsung menyala dengan isi contoh (**Mode Demo**).

### Pakai database sendiri

Cukup satu baris.

1. Buat project gratis di [Supabase](https://supabase.com/dashboard) dan simpan sandi databasenya.
2. Salin `.env.example` menjadi `.env`. Isi `DATABASE_URL` dengan alamat pooler dari tombol **Connect** di dasbornya, lalu ganti `[YOUR-DATABASE-PASSWORD]`, termasuk kurungnya, dengan sandi tadi.

   ```dotenv
   DATABASE_URL=postgresql://postgres.abcdefgh:sandi-database@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
   ```

3. Jalankan `npm run dev`. Database yang masih kosong disiapkan saat itu juga: tabel, hak akses, tempat foto, dan kunci rahasianya.
4. Buka **Profil** dan buat akun **Owner**. Dasbornya menuntun langkah berikutnya, termasuk mengaktifkan unggahan foto.

Pengaturan lain semuanya opsional. Daftarnya ada di **[`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md)**.

---

## 🗄️ Merawat database

### Memperbarui aplikasi

Perubahan database ikut di dalam kodenya. Di Vercel, build situs yang tayang menerapkannya sendiri, selama **Enable access to System Environment Variables** di halaman Environment Variables aktif. Bila gagal, build-nya batal dan versi sebelumnya tetap tayang. Di tempat lain, `npm run dev` dan `npm run build` memberi tahu bila ada yang belum diterapkan; terapkan dengan `npm run db:migrate -- --apply`. Tanpa `-- --apply`, perintah itu hanya uji coba dan tidak menyimpan apa pun.

### Pindah dari versi 1.5 ke bawah

Database yang sudah berisi tetap dipakai, dan foto serta lagunya tidak berpindah tempat. Yang berganti hanya cara situs menghubunginya. Tidak ada yang berubah di sana sebelum langkah keempat.

1. Isi `DATABASE_URL` di `.env`. Nilai lama lainnya boleh dibiarkan.
2. Buat cadangan: `npm run db:backup -- --photos`.
3. Uji coba: `npm run db:migrate`. Semuanya dijalankan lalu dibatalkan, dan laporannya menyebut apa yang akan berubah.
4. Simpan: `npm run db:migrate -- --apply`. Isi setiap tabel dibandingkan sebelum dan sesudahnya. Kolom yang dirapikan disebutkan satu per satu, dan perubahan lain membatalkan semuanya. Situs versi lama tetap bisa berjalan di database ini.
5. Tambahkan `DATABASE_URL` di Vercel, lalu deploy versi baru.
6. Pasang kunci unggahan di **Pengaturan → Unggahan**. Sampai kuncinya terpasang, unggahan baru ditolak; halaman dan foto yang sudah ada tidak terpengaruh.
7. Setelah versi baru berjalan baik, hapus `NEXT_PUBLIC_SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` dari Vercel, lalu nonaktifkan kunci lamanya di dasbor Supabase (**Settings → API Keys**).

### Mencadangkan database

Paket gratis Supabase tidak membuat cadangan otomatis, jadi simpan salinannya sendiri secara berkala:

```bash
npm run db:backup                 # seluruh tabel
npm run db:backup -- --photos     # ditambah foto, video, dan lagu
```

Hasilnya tersimpan di folder `cadangan/`, yang tidak ikut ke Git karena memuat data pribadi pengunjung. Untuk mengembalikannya, jalankan `npm run db:restore -- cadangan/<tanggal>`: perintah ini memeriksa cadangannya dulu, dan baru menyimpan bila ditambah `--apply`.

---

## ☁️ Deploy ke Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdiasera%2Fopenweb&project-name=ruang-bersama&repository-name=ruang-bersama&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D)

Tombol ini menyalin repository ke akunmu, membuatkan database Supabase, dan memasang alamatnya sendiri. Tidak ada yang perlu diisi.

Databasenya sudah ada, atau ingin mengikuti pembaruan repository ini?

1. **Fork** repository ini, lalu impor di [vercel.com/new](https://vercel.com/new).
2. Isi satu **Environment Variable**: `DATABASE_URL`, nilainya sama dengan di [komputermu](#pakai-database-sendiri).
3. Klik **Deploy**. Build ini juga menyiapkan databasenya bila masih kosong.

Setelah situsnya tayang:

1. Buka tab **Profil** dan buat akun Owner. Lakukan segera, karena pendaftar pertama menjadi pemilik situsnya.
2. Isi alamat situs di **Pengaturan → SEO**, supaya `/sitemap.xml`, `/robots.txt`, `/feed.xml`, `/feed.json`, dan kartu tautan memakai domainmu.
3. Centang **Enable access to System Environment Variables** di halaman **Environment Variables**, supaya pembaruan berikutnya menerapkan perubahan databasenya sendiri.
4. Dekatkan server dengan databasenya: di **Settings → Functions → Function Regions**, pilih wilayah yang sama dengan project Supabase (misalnya Singapore), lalu deploy ulang. Bawaannya Washington, D.C., sehingga halaman yang membaca database di Asia menunggu perjalanan antarbenua.

**Self-hosted (Node.js / Docker / VPS):** isi `DATABASE_URL`, lalu jalankan `npm run build && npm run start` pada Node.js `>=22.18`. Di balik reverse proxy (Cloudflare/Nginx), baca dulu [`TRUSTED_PROXY`](./docs/CONFIGURATION.md#nilai-opsional).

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
├─ database/                    # Struktur database: migrasi bernomor, definisi, dan jembatan dari versi lama
├─ scripts/                     # Pemeriksaan otomatis dan perintah database (cadangan, pemulihan, migrasi)
├─ docs/
│  ├─ ARCHITECTURE.md           # Dokumentasi mendalam arsitektur, keamanan, dan alur teknis
│  ├─ CONFIGURATION.md          # Semua pengaturan opsional, serta cara mengganti sandi dan rahasia
│  └─ screenshots/              # Cuplikan tampilan Mode Demo terang & gelap
└─ .github/                     # Workflow CI, panduan kontribusi, kebijakan keamanan, funding, dan template Issue/PR
```

---

## 🧪 Skrip & pemeriksaan kualitas

[CI](./.github/workflows/ci.yml) menjalankan lint, tiga pemeriksaan `check:*`, tes unit dan database, build, pemeriksaan tipe, dan audit dependensi produksi pada setiap push ke `main` dan setiap pull request. Perintah `dev`, `start`, dan `test:e2e` dijalankan terpisah.

| Perintah | Kegunaan |
| :--- | :--- |
| `npm run dev` | Menyiapkan database yang masih kosong, lalu menjalankan server pengembangan lokal di `http://localhost:3000`. |
| `npm run build` | Membangun bundel produksi Next.js (Turbopack + React Compiler). Di Vercel, build situs yang tayang lebih dulu menerapkan perubahan database. |
| `npm run start` | Menjalankan server produksi dari hasil `build`. |
| `npm run lint` | Memeriksa kualitas kode dengan ESLint. |
| `npm run typecheck` | Memeriksa tipe statis dengan TypeScript (`tsc --noEmit`). |
| `npm run check:media-formats` | Memastikan daftar format media dan batas badan permintaan server selaras. |
| `npm run check:share-target` | Memastikan konstanta PWA Share Target selaras dengan `public/sw.js`. |
| `npm run check:types` | Memastikan tipe database di `src/lib/db/` mengikuti folder `database/`. |
| `npm run test:unit` | Menjalankan seluruh tes Vitest: unit (keamanan, autentikasi, OKLCH, QR, optik & fisika Liquid Glass serta ruang 4D) dan database (migrasi, hak akses, dan semua kueri) di PostgreSQL 17 dan 19. |
| `npm run test:e2e` | Menjalankan uji E2E Playwright (rute publik, gestur Liquid Glass, panggung 3D/4D, dan audit WCAG 2.2 AA Terang & Gelap). |
| `npm run audit:prod` | Memeriksa celah keamanan pada dependensi produksi. |
| `npm run db:backup` | Menyimpan salinan seluruh tabel ke `cadangan/`; tambahkan `-- --photos` untuk berkasnya juga. |
| `npm run db:restore -- <folder>` | Memeriksa cadangan, lalu memulihkannya bila ditambah `--apply`. |
| `npm run db:migrate` | Uji coba menyiapkan atau memperbarui database dari folder `database/`; menyimpan hanya dengan `-- --apply`. |
| `npm run db:types` | Membuat ulang tipe TypeScript dari migrasi. |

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
