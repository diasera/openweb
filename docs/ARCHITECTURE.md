# Arsitektur & Desain Teknis

Dokumen ini menjelaskan arsitektur **Pola Sarang Laba-Laba** yang menjadi fondasi
**Ruang Bersama**, pemetaan setiap folder di `src/`, alur media, lapisan keamanan,
dan keputusan teknis utama. Untuk panduan instalasi dan mulai cepat, lihat
[`README.md`](../README.md). Semua pengaturan dijelaskan di
[`CONFIGURATION.md`](./CONFIGURATION.md).

---

## Daftar isi

- [1. Pola Sarang Laba-Laba](#1-pola-sarang-laba-laba)
- [2. Peta direktori `src/`](#2-peta-direktori-src)
- [3. Pusat logika utama (`src/lib/`)](#3-pusat-logika-utama-srclib)
- [4. Sistem UI, Motion, dan Skeleton (`src/components/`)](#4-sistem-ui-motion-dan-skeleton-srccomponents)
- [5. Alur media, format, dan batas ukuran](#5-alur-media-format-dan-batas-ukuran)
- [6. Keamanan berlapis](#6-keamanan-berlapis)
- [7. SEO, Feed, dan Open Graph](#7-seo-feed-dan-open-graph)
- [8. Database](#8-database)
- [9. Catatan versi dependensi](#9-catatan-versi-dependensi)

---

## 1. Pola Sarang Laba-Laba

Seluruh codebase mengikuti satu prinsip utama (lihat juga [Panduan Berkontribusi](../.github/CONTRIBUTING.md#aturan-pengembangan)):
**satu pusat logika melayani banyak cabang fitur**, sehingga tidak ada aturan yang
ditulis berulang atau berjalan sendiri-sendiri.

```mermaid
graph TD
  SC["site-config + theme + seo"] --> PUB["Halaman Publik (src/app/*)"]
  SC --> ADM["Panel Admin (src/app/profil/(admin)/*)"]
  SC --> OG["Kartu OG & Feed (/api/og, /feed.*)"]

  MF["media-formats + uploads + storage"] --> PIN["Buat & Edit Pin"]
  MF --> MOD["Moderasi Admin"]
  MF --> MUS["Musik Latar"]

  SEC["security (rate-limit + maintenance)"] --> API["Route Handlers (src/app/api/*)"]
  SEC --> ACT["Server Actions"]
  STORE["store (semua perubahan data)"] --> API
  STORE --> ACT

  MOT["motion + ui primitives + skeleton"] --> PUB
  MOT --> ADM
```

Aturan praktis saat menambah atau mengubah fitur:

1. **Cari sebelum membuat** — perluas modul pusat yang sudah ada alih-alih menyalin logika ke komponen baru.
2. **Satu kontrak validasi** — batas karakter, MIME, dan skema dipakai bersama oleh klien, API/Server Action, dan SQL.
3. **Folder sesuai kategori** — file di root `src/lib/` hanya untuk primitif lintas-domain murni (`action-result.ts`, `categories.ts`, `constants.ts`, `env.mts`, `setup.mts`); selebihnya wajib berada di folder kategorinya (`theme/`, `data/`, `uploads/`, dst.).

---

## 2. Peta direktori `src/`

```text
src/
├─ proxy.ts                      # Edge/Node proxy (mengecualikan header next-action agar body foto tidak terpotong)
├─ app/                          # App Router: halaman publik, area profil/admin, SEO endpoints, dan API routes
│  ├─ (halaman publik)           # /, /galeri, /album, /blog, /agenda, /anggota, /kilas-balik, /buat, /pesan, /pin/[id], ...
│  ├─ profil/
│  │  ├─ [slug]/                 # profil publik anggota (kanonis via redirect permanen dari UUID)
│  │  ├─ (auth)/                 # login & setup owner pertama
│  │  └─ (admin)/                # dashboard, settings, media, albums, blog, agenda, members, messages, comments, music, visitors, accounts
│  └─ api/                       # agenda, bell, blog-image, comments, media, music, og, pesan, push, pwa, reactions, search, track, uploads
├─ components/
│  ├─ ui/                        # primitif desain (Button, Card, Chip, Avatar, HorizontalRail, MediaCarousel, LazyMediaLightbox, Modal <dialog>, LiquidGlassDefs, LiquidGlassSurface, LiquidGlassLens, PrismaticDisplay, PhonePreviewFrame, CountUp, ...)
│  ├─ motion/                    # motion.css, MotionProvider (LazyMotion/domMax), springs.ts, useLiquidScrub, useLiquidJelly, LayoutPill, SharedMorph (<ViewTransition>), KineticWords, depth pointer, dan RouteSkeleton
│  ├─ illustrations/             # Hairline (7 varian isometrik empty/offline) & Anatomy (figur arsitektur RSC+Client)
│  ├─ public/                    # shell publik, Kapsul Atas, tab bar, pencarian cepat, komposer media, pemutar musik, artikel & TOC, Kilas Balik Story Deck, PwaInstallCard
│  ├─ admin/                     # kit admin bersama (AdminPage, AdminTabs, AdminList, AdminFormDialog, ImageField, SerpPreview, IslandSave, ...)
│  ├─ media-editor/              # editor foto/video non-destruktif berbasis WebGL/Canvas (lazy-loaded)
│  ├─ auth/                      # formulir autentikasi & setup owner
│  └─ seo/                       # injeksi JSON-LD terstruktur
└─ lib/
   ├─ action-result.ts           # kontrak hasil Server Action: pesan gagal, atau segarkan halaman yang berubah
   ├─ categories.ts              # daftar kategori & warna kategori terpusat
   ├─ constants.ts               # konstanta global (batas unggah, bucket, rute editor, retensi data)
   ├─ env.mts                    # pembacaan environment variables aman (juga dipakai skrip Node)
   ├─ setup.mts                  # memeriksa pengaturan: situs dengan database, mode demo, atau ditolak
   ├─ theme/                     # presets.ts (5 preset atmosfer), engine.ts (OKLCH + kontras ganda WCAG/APCA), index.ts
   ├─ admin/                     # bacaan panel kelola dan sesi admin (satu pintu index.ts, kueri di sql/), daftar berhalaman, guard validasi action
   ├─ agenda/                    # kalkulasi fase acara, file .ics, tautan Google/Outlook Calendar & Peta
   ├─ api/                       # satu pintu aksi publik (asal, kuota, blokir IP, isi), pembaca body, dan bentuk respons
   ├─ assets/                    # spesifikasi & pengelolaan 7 jenis gambar terkelola (logo, favicon, hero, avatar, cover)
   ├─ auth/                      # sesi cookie HMAC, scrypt OWASP (N=32768), matriks izin fitur per akun
   ├─ blog/                      # sanitasi HTML, ekstensi Callout TipTap, ekstraktor Daftar Isi (TOC) & validator dokumen
   ├─ data/                      # bacaan publik: index.ts (satu pintu + aturan cache), shapes.ts (kolom yang boleh sampai ke pengunjung), sql/ (kueri), demo/ (isi contoh)
   ├─ db/                        # koneksi PostgreSQL, dua akun terbatas, dan tipe hasil migrasi (lihat bagian 8)
   ├─ feedback/                  # antrean toast & umpan balik antarmuka
   ├─ hooks/                     # React hooks bersama (useDialogFocusTrap, useDraftUploads, useFormDirty, useMediaDrafts, useNow, ...)
   ├─ media/                     # alur hidup Pin (pins.ts), letak berkasnya (files.ts), finalisasi unggahan, kontrak slide, metadata & urutan geser pin, cahaya foto, revalidasi ISR
   ├─ media-editor/              # geometri crop, filter warna, pipeline render ekspor
   ├─ media-formats/             # registry tunggal MIME/ekstensi/magic-bytes foto, video, dan audio
   ├─ members/                   # pembuatan slug unik anggota & agregasi aktivitas/mention dua arah
   ├─ messages/                  # encoder & parser Songfess untuk pesan anonim
   ├─ music/                     # state pemutar musik latar (context waktu terpisah untuk mencegah re-render), antrean Shuffle/Repeat/Mute & MediaSession, aturan musik Pin (titik mulai) dan soundtrack konten (putar otomatis, lanjut playlist)
   ├─ navigation/                # registry rute aplikasi & pemetaan layout skeleton
   ├─ og/                        # komponen kartu Open Graph 1200×630 (Satori/ImageResponse) + logo situs
   ├─ push/                      # pemeriksaan langganan (anti-SSRF) & pengiriman Web Push (VAPID)
   ├─ pwa/                       # registrasi Service Worker & protokol Web Share Target (file + title/text)
   ├─ qr/                        # encoder QR Code Byte-mode offline murni TypeScript (SVG & Canvas, quiet zone 4 modul)
   ├─ reactions/                 # definisi kunci reaksi emoji cepat & skema validasi Zod
   ├─ secrets/                   # rahasia situs: dari environment, atau yang dibuat dan disimpan di database
   ├─ security/                  # kuota atomik di Postgres & jadwal pembersihan retensi data
   ├─ seo/                       # metadata halaman, judul Pin, JSON-LD, feed RSS/JSON (author + cover), escape XML, dan revalidasi sitemap
   ├─ site-config/               # skema, normalisasi, defaults, ikon, dan resolver hero konfigurasi situs
   ├─ story-card/                # generator kanvas Kartu Story 9:16 (PNG untuk pesan, anggota, pin, acara, artikel & kilas balik) + ekspor Video Recap 9:16 MIT (Canvas 2D + MediaRecorder)
   ├─ store/                     # semua perubahan data: satu pekerjaan, satu transaksi (lihat bagian 8)
   ├─ storage/                   # satu-satunya pintu ke Supabase Storage: alamat berkas, kunci server, dan operasinya
   ├─ uploads/                   # kebijakan ukuran/tipe, tiket tanda tangan unggah, form-images terpadu, finalisasi & penyapuan yatim
   ├─ utils/                     # cn (tailwind-merge), warna OKLCH/WCAG/APCA, parser perangkat MIT, format waktu, localStorage aman
   ├─ visitors/                  # identitas pengunjung bertanda tangan, pencatatan kunjungan, dan status lonceng
   └─ wrapped/                   # agregator data Kilas Balik komunitas ber-cache (tag "wrapped")
tests/
├─ unit/                         # Vitest: sanitasi XSS/URL, anti-SSRF push, IP proxy, scrypt/JWT, OKLCH contrast, QR, Songfess, slug, navigasi tab, sumber data, kelengkapan pengaturan
├─ database/                     # Vitest di PostgreSQL 17 dan 19: migrasi, hak akses, aturan, cadangan, koneksi, semua bacaan, semua perubahan data, dan endpoint
└─ e2e/                          # Playwright + @axe-core/playwright: smoke demo-mode, dialog keyboard, audit WCAG 2.2 AA Light/Dark
public/
└─ demo/                         # ilustrasi, potret, dan video isi contoh, digambar khusus untuk template ini
```

---

## 3. Pusat logika utama (`src/lib/`)

- **Konfigurasi situs (`src/lib/site-config/`)** — Satu sumber kebenaran untuk identitas situs, label istilah anggota, hero beranda (`resolveHeroContent` di `hero.ts`), kontak, dan SEO. Sub-entry `client.ts` mengekspor opsi & batas yang aman dipakai komponen klien tanpa menarik kode khusus server. Situs tanpa logo memakai `SiteGlyph` (`src/components/ui/site-glyph.tsx`): huruf depan namanya, atau lambang Ubin selama namanya masih bawaan. Kapsul atas, ikon aplikasi, dan kartu tautan berbagi komponen itu, sedangkan ikon tab mengikuti aturan yang sama lewat `siteIcon` di `icons.ts`.
- **Tema & kontras warna (`src/lib/theme/` + `src/lib/utils/color.ts`)** — Konversi perseptual **OKLCH**, token wide-gamut Display P3, serta perhitungan kontras ganda **WCAG 2.2 AA & APCA (`Lc`)** dipusatkan di `utils/color.ts` dan dipakai bersama oleh 5 preset atmosfer tema (`theme/presets.ts` & `theme/engine.ts`), sehingga setiap warna merek yang dipilih admin otomatis menurunkan `--primary-readable` yang nyaman dibaca di mode terang maupun gelap, serta `--primary-on-photo` untuk panel yang latarnya ikut warna foto (`PHOTO_PANEL`).
- **Registri navigasi (`src/lib/navigation/app-routes.ts`)** — Satu daftar rute memasok bilah bawah ponsel, rel desktop di Kapsul Atas, panel cepat, arah gerak antarhalaman, dan skeleton. Bilah berisi Beranda, Galeri, satu tab pilihan admin (`site_settings.nav_tab`: Blog, Agenda, Album, atau Anggota; bawaan Blog), dan Profil, dengan tombol Buat di tengah. `getAppQuickLinks` menurunkan ubin panel cepat dari sisa rute, jadi tidak ada tujuan yang muncul dua kali.
- **Pembacaan data & mode demo (`src/lib/data/`, `src/lib/admin/`)** — Halaman publik membaca lewat `@/lib/data`, panel kelola lewat `@/lib/admin`; tidak ada halaman yang menulis kueri sendiri.
  - *Kolom.* Daftar kolom di `shapes.ts` dipakai kuerinya sekaligus menjadi tipenya, jadi kolom pribadi tidak bisa ikut terkirim tanpa sengaja.
  - *Sumber.* Hanya `source.ts` yang menentukan dari mana data publik dibaca. Tanpa database, isinya data demo generik, sehingga repository dapat langsung dicoba setelah `git clone`.
  - *Kegagalan.* Bacaan yang gagal melempar galat, bukan mengembalikan daftar kosong: halaman yang tersimpan tetap menyajikan versi terakhirnya, dan `error.tsx` menawarkan coba lagi. Hanya bagian opsional (`optionalRead`) yang boleh kosong, dan kegagalannya tidak ikut tersimpan di cache.
  - *Pengaturan situs* dinormalkan *setelah* dibaca dari cache, karena Data Cache bertahan lintas deploy: entri dari versi sebelumnya tetap mendapat nilai bawaan untuk kolom baru.
- **Perubahan data (`src/lib/store/`)** — Route Handler dan Server Action memeriksa izin dan isian, lalu memanggil satu fungsi di sini. Tidak ada kueri perubahan di tempat lain; ESLint menolak `writeDb()` di luar lapisan data.
  - *Satu transaksi.* Satu pekerjaan tersimpan utuh atau tidak sama sekali: Pin bersama slide, tag, dan lagunya; blokir IP bersama penghapusan komentarnya.
  - *Penolakan dan gangguan dibedakan.* `Rejected` membawa pesan untuk pengguna (data sudah dihapus, berubah di sesi lain, tiket sudah dipakai). Galat lain dicatat di server, dan pengguna mendapat pesan umum. `attempt` mengubah keduanya menjadi hasil yang sama bentuknya.
  - *Bersamaan.* Baris dikunci dari induk ke isinya dengan urutan yang sama di semua pekerjaan. Slug dan urutan pustaka lagu diberikan bergantian, jadi dua penyimpanan bersamaan tidak berebut alamat atau nomor.
- **Tag & sebutan anggota dua arah (`src/lib/members/activity.ts`, `tags.ts`)** — Profil anggota menampilkan pin yang menandai mereka dan artikel yang menyebut mereka, sementara halaman pin dan artikel menampilkan chip anggota terkait. Tag pin dipilih langsung di Buat Pin / Edit postingan (`MemberTagPicker`); nama yang disebut di judul/caption hanya muncul sebagai saran sekali ketuk. Tag kiriman pengunjung baru terbaca publik setelah pin disetujui. Halaman pin merangkumnya menjadi satu baris (`MentionedMembers compact`, `summarizeNames`). Artikel tetap dicocokkan otomatis terhadap nama lengkap maupun token nama panggilan ≥ 3 karakter.
- **Penyimpanan lokal aman (`src/lib/utils/storage.ts`)** — Seluruh kunci `localStorage` didaftarkan di satu tempat dengan penanganan mode privat browser, kuota penuh, dan JSON rusak.
- **Waktu bebas hydration mismatch (`src/lib/utils/time.ts` + `src/components/ui/relative-time.tsx`)** — Format tanggal, jadwal, ubin agenda, dan singkatan zona waktu Indonesia (`WIB`/`WITA`/`WIT`) dibangun deterministik dari `zonedParts()` tanpa ketergantungan tabel ICU yang berbeda antara Node.js server dan browser klien; `<RelativeTime>` beralih ke waktu relatif (*"5 menit lalu"*) pasca-hidrasi lewat detak bersama `useNow`.

---

## 4. Sistem UI, Motion, dan Skeleton (`src/components/`)

- **Token desain kustom (`src/app/globals.css` + `src/lib/utils/cn.ts`)** — Tipografi (`text-display`, `text-title-1`, `text-footnote`, dll.), radius (`rounded-pin`, `rounded-card`, `rounded-island`), dan warna semantik (`text-tone-blue-text`, dll.) didefinisikan di CSS dan didaftarkan pada konfigurasi `tailwind-merge` di `cn.ts` agar penggabungan class tidak saling menghapus.
- **Navigasi** — `MotionLink` menunda pramuat rute sampai pengunjung mengarahkan kursor atau memfokuskan tautan lewat keyboard. Dalam mode ringan, pramuat otomatis tetap mati. Nilai `prefetch` eksplisit dari pemanggil diutamakan, dan `prepareFully` menyiapkan seluruh isi tujuan yang tersimpan (kartu Pin). `navigate` dari `useAppMotion` menerima `replace` serta jenis gerak; `swipe` membuat rute diam karena isinya sudah digeser masuk oleh jari. `MotionPage` mengatur masuk halaman, dengan jenis gerak yang dikunci saat dipasang, dan `SharedMorph` menghubungkan elemen bernama tanpa membungkus seluruh proses pemuatan awal dalam transisi.
- **Gerak dan kaca** — `MotionProvider` memuat `domAnimation` secara asinkron. `useLiquidScrub` dan `useLiquidJelly` dipakai bersama untuk gestur navigasi dan kontrol. Salinan isi untuk lensa pembesar hanya dirender selama lensa terangkat. Saat pengurangan gerak aktif, pil langsung mengikuti pilihan terdekat. `CrystalGlass` mempertahankan gradien tepi, pantulan, dan warna tema saat efek latar dikurangi.
- **Gulir galeri** — `MediaGrid` memakai `listReveal` dengan `revealOnScroll` dimatikan. Animasi masuk desktop terbatas pada enam kartu pertama. Pada layar sentuh, semua kartu langsung terlihat. Titik pengumuman dan acara berdenyut dua kali, lalu diam. Mode ringan dan pengurangan gerak melewati denyut sejak awal.
- **Bilah bawah** — Bilah memakai profil `chrome` dari `CrystalGlass`; tombol Buat di tengahnya memakai semburat aksen `crystal-glass-tinted` tanpa penyaring latar kedua. Tahan atau tarik Buat ke atas untuk membuka aksi cepat (Pesan Anonim, Kilas Balik). Gradasi statis di bagian bawah menjaga keterbacaan label tanpa menambah penyaring latar. Warna aksen tetap terlihat pada ikon aktif. Saat pengunjung meminta kontras tinggi atau mengurangi transparansi, permukaan solid menggantikan gradasi.
- **Aksi halaman di Kapsul Atas (`src/components/public/page-actions.tsx`)** — Halaman detail (Pin, artikel, profil anggota) menampilkan judul aslinya. Satu aksi tampil langsung sebagai tombol, sedangkan dua aksi atau lebih dirangkum dalam menu ⋯. Di halaman Pin menu itu memuat unduhan foto yang sedang dilihat, yang dikabarkan panggung lewat `src/lib/media/viewed-media.ts`. Menu memakai `LiquidPopover role="menu"` dengan `LiquidMenuItem` (juga dipakai menu kalender): fokus otomatis ke item pertama, panah atas/bawah, Home/End, Tab untuk menutup, dan fokus kembali ke pemicu setelah memilih.
- **Halaman Pin (`src/components/public/pin/`)** — `PinStage` memegang rel foto, rel foto kecil, dan lembar detail; ukurannya dihitung CSS dari rasio foto (`pin.module.css`), jadi HTML server sudah benar sejak bingkai pertama.
  - *Rel geser* `useSnapTrack` (`src/components/motion/`) memakai scroll-snap peramban dan dipakai bersama `MediaCarousel`. Pin tetangga hanya satu foto intip di kedua ujungnya. Begitu sampai, alamatnya dibuka dengan `replace`, sedangkan `src/lib/media/pin-entry.ts` menitipkan foto dan tinggi panggung supaya pergantiannya menyambung, termasuk di kerangka pemuatan (`PinSkeleton`).
  - *Urutan* disusun `orderPins` dan disimpan `src/lib/data/pins.ts` dengan tag `pin-order`. Halaman Pin tersimpan (ISR), dan `revalidatePinPages` menyegarkan semuanya karena satu Pin tampil juga di halaman Pin lain. Pin berikutnya disiapkan penuh setelah foto pertama tampil, kecuali di mode ringan.
  - *Cahaya foto* `PhotoLight` (`src/components/ui/`) menghaluskan berkas kecil yang sama dengan rel foto satu kali di kanvas. Lembar detail membawa salinan cahaya yang sejajar dengan layar, sehingga tampak seperti kaca tanpa `backdrop-filter` yang dihitung ulang setiap digulir. Berkas kecil itu juga mengisi bingkai foto sampai foto utamanya tiba.
- **Grafis adaptif** — `GraphicsProvider` di `src/components/3d/graphics-provider.tsx` mengatur efek selama halaman terbuka. Beranda seluler menggunakan latar CSS. Di desktop, dekorasi 3D beranda baru dimuat setelah `LiquidBackdrop` berhasil menggambar satu frame. Pembuatan konteks meminta peramban menolak jalur WebGL2 yang sangat lambat melalui `failIfMajorPerformanceCaveat`.
- **Mode ringan** — Menonaktifkan Tampilan Spasial di Profil, mengaktifkan penghemat data yang terdeteksi, atau meminta kontras tinggi maupun pengurangan transparansi akan menonaktifkan panggung WebGL dan cahaya foto di halaman Pin. Saat konteks gagal atau hilang, halaman yang sama juga beralih ke mode ringan. Galeri tetap menyediakan pratinjau dan navigasi, sedangkan kartu anggota tetap menampilkan kode QR. Pengaturan gerak terbatas tetap dihormati.
- **Pengukuran gulir** — Selama gulir aktif, sampel `requestAnimationFrame` dinilai per 12 interval. Jika sedikitnya enam interval mencapai 40 ms, efek diringankan hingga muat ulang. Ini heuristik lokal yang dapat dipicu oleh beban CPU maupun grafis. Tidak ada identitas GPU atau hasil pengukuran yang dikirim, dan pilihan Profil tidak ditimpa.
- **Pemuatan sesuai kebutuhan** — `src/components/3d/lazy-3d.tsx` memisahkan mesin gambar dari kontrol galeri. Panggung berbagi siklus hidup `SpatialCanvas`, termasuk jeda saat tab atau panggung tersembunyi. Komponen penyunting dan penampil media besar juga dimuat secara dinamis. Foto utama Pin dan tampilan layar penuh memakai `ResilientImage`, yang beralih ke berkas asli bila pengoptimal gambar gagal.
- **Unduhan yang gagal** — Setiap `dynamic()` dibungkus `onDemand` (`src/components/ui/on-demand.tsx`), dan `import()` lain memakai `loadOnDemand` (`src/lib/utils/on-demand.ts`); lint menolak yang melewatinya. Tanpa itu, satu berkas yang gagal diunduh mengganti seluruh halaman dengan layar galat. Bagian yang dibuka pengguna ditutup lagi dengan alasan di kapsul atas, hiasan diganti tampilan ringannya, dan bagian isi halaman menampilkan tombol coba lagi. `NoticeView` sengaja tidak dimuat belakangan, karena dialah yang menampilkan pesan saat jaringan putus.
- **Skeleton per rute (`src/components/motion/route-skeleton.tsx`)** — Setiap rute di `src/lib/navigation/app-routes.ts` dan `ADMIN_FEATURE_META` mendeklarasikan jenis layout skeleton-nya; `loading.tsx` di root maupun admin langsung merender kerangka halaman yang sesuai. `bleed` pada layout menyamai `PageShell bleed` untuk halaman yang sampai ke tepi layar.
- **Kit Admin terpadu (`src/components/admin/`)** — Semua halaman kelola dibangun dari primitif yang sama (`AdminPage`, `AdminTabs`, `AdminList`, `AdminFormDialog`, `ImageField`, `SerpPreview`, `IslandSave` dengan pintasan `Ctrl/⌘+S`), sementara validasi argumen Server Action dijaga oleh `src/lib/admin/guard.ts`.

---

## 5. Alur media, format, dan batas ukuran

### Ukuran gambar pada kartu

`MediaGrid` meneruskan jumlah item dan kepadatan yang sama ke `Masonry` dan `masonryImageSizes`. Kartu dan avatar memakai `responsiveImageSizes` agar gambar yang dimuat belakangan dapat menggunakan lebar aktual melalui `sizes="auto, …"`. Dua kartu pertama di galeri dan detail album memakai ukuran responsif langsung untuk pramuat.

`images.imageSizes` di `next.config.ts` menyediakan lebar tambahan di bawah 640 piksel. Pada layar 390 piksel dengan DPR 2,75, kartu 173 piksel membutuhkan sekitar 476 piksel gambar. Pilihan 480 piksel mendekati kebutuhan itu. Setiap lebar tambahan juga menambah entri `srcset` dan kemungkinan varian cache.

Setelah mengubah padding `pageMainClass`, celah atau jumlah kolom, periksa `currentSrc` pada kedua kepadatan dengan cache kosong. Tes galeri memakai gambar uji lokal karena data demo berupa gradien. Gunakan foto yang sama untuk membandingkan gulir dan ukur transfer aktual secara terpisah.

### Pencarian dan paginasi galeri

Halaman `/galeri` menyimpan pencarian, jenis, kategori, bentuk, dan tampilan di URL. Kontrol dan tautan halaman memakai `galleryQuery` di `src/lib/media/filter.ts`. Perubahan filter kembali ke halaman pertama. Saat pengguna mengetuk filter sambil mengetik, `GaleriBrowser` mengirim kata kunci terbaru bersama pilihan itu dan membatalkan pencarian yang tertunda.

`getApprovedMediaPage` di `src/lib/data/sql/media.ts` menyaring seluruh koleksi sebelum paginasi, lalu mengurutkan berdasarkan sematan, waktu pembuatan, dan ID secara menurun. Kartu dan semua hitungannya diambil dalam satu kueri, jadi angkanya selalu cocok dengan daftarnya. Hasil mencakup 24 kartu per halaman secara default, jumlah kecocokan per jenis, dan ketersediaan video di seluruh koleksi. Jumlah slide mencakup sampul. Filter potret dan lanskap mensyaratkan selisih lebih dari 6% terhadap sisi pendek.

Mode demo menggunakan aturan yang sama di memori (`filterMediaCollection` di `src/lib/data/demo/`). Keduanya punya tesnya sendiri: `tests/database/public-reads.suite.ts` dan `tests/unit/media-filter.test.ts`.

### Satu komposer untuk Buat & Edit

Pembuatan pin publik (`/buat`) dan pengeditan postingan admin memakai komposer carousel yang sama (`src/components/public/media-composer.tsx`), state draf yang sama (`useMediaDrafts`), editor foto non-destruktif yang sama (`DraftPhotoEditor`), serta pipeline unggah yang sama (`useDraftUploads`). Penyimpanan edit menulis susunan slide, detail, tag, dan musiknya dalam satu transaksi (`editPin` di `src/lib/store/pins.ts`), dan ditolak bila postingannya sudah berubah sejak editor dibuka.

### Alur hidup sebuah Pin

`src/lib/media/pins.ts` mengubah baris dan berkas sebuah Pin bersama-sama, dengan satu aturan: berkas hanya berada di bucket publik selama Pin-nya disetujui.

- **Baru.** Setiap Pin mulai sebagai kiriman yang menunggu. Kiriman admin langsung disetujui lewat jalur yang sama dengan tombol Setujui; bila itu gagal, Pin-nya tetap aman di antrean.
- **Disetujui.** Berkas dibuka lebih dulu, baru barisnya tayang. Lagu kirimannya masuk pustaka, atau diganti lagu pustaka yang berkasnya sama persis.
- **Ditolak.** Barisnya disembunyikan lebih dulu, baru berkasnya ditarik.
- **Dikirim ulang.** Bila jawabannya hilang di jalan, formulir mengirim tiket yang sama lagi. Server mengenali Pin yang berkasnya sama persis dan menjawab dengan statusnya, tanpa membuat Pin kedua.
- **Gagal atau bertabrakan.** Gangguan sesaat di penyimpanan dicoba lagi, dan setiap pemindahan yang dijawab galat dilihat dulu hasilnya di tujuan. Berkas selalu ditaruh ulang menurut status terakhir di database. Penolakan menghapus unggahannya (4xx), sedangkan gangguan sesaat menyimpannya (5xx) supaya kiriman bisa diulang tanpa mengunggah lagi.

### Format yang didukung (`src/lib/media-formats/`)

- **Foto:** JPEG, PNG/APNG, GIF, WebP, dan AVIF. File HEIC/HEIF dinormalisasi ke JPEG di Web Worker sebelum masuk editor atau Storage; BMP, TIFF, dan JPEG XL dinormalisasi bila browser perangkat mendukung dekodenya. Gambar animasi (GIF/APNG/WebP/AVIF animasi) dijaga utuh tanpa diraster diam-diam menjadi satu frame.
- **Video:** MP4/M4V, WebM, MOV/QuickTime, dan 3GP.
- **Audio:** MP3, M4A/AAC, Ogg/Opus/Vorbis, WebM Audio, FLAC, dan WAV (file M4P ber-DRM ditolak dengan pesan jelas).

### Sinkronisasi batas ukuran & direct signed upload

Seluruh unggahan biner — baik media galeri, audio musik, maupun **7 jenis gambar terkelola** (logo, favicon, hero, avatar anggota, cover artikel, cover album, dan gambar isi blog) — menggunakan **direct signed upload** langsung dari browser ke Supabase Storage dengan tiket terverifikasi (`src/lib/assets/managed-image-specs.ts`, `src/lib/uploads/form-images.ts`, `/api/uploads/sign`, `/api/blog-image`). Browser hanya memegang izin untuk satu path baru yang berlaku dua jam, bukan kunci. Batas ukuran didefinisikan satu kali di `UPLOAD_LIMITS` (`src/lib/constants.ts`: **50 MB** untuk foto, video, dan audio, sama dengan batas paket Supabase Free, serta **10 MB** untuk lagu yang diunggah saat membuat Pin):

- `file_size_limit` bucket di `database/definitions/30_storage.sql` (dicek `npm run test:unit`) dan batas Web Share Target di `public/sw.js` (dicek `npm run check:share-target`) mengikuti angka yang sama.
- Satu fungsi, `uploadFile` di `src/lib/uploads/client.ts`, mengirim semua berkas. File sampai 6 MB dikirim sekali jalan; yang lebih besar per potongan 6 MB lewat TUS ke endpoint bertanda tangan `/storage/v1/upload/resumable/sign` (header `x-signature`). Keduanya mencoba lagi selama hampir 40 detik, juga saat perangkat sempat offline; sambungan yang diam selama satu menit dianggap putus. Bila tetap putus, percobaan berikutnya memakai izin yang sama dan melanjutkan dari potongan terakhir.
- Hampir semua penolakan Storage berstatus 400 dengan status aslinya di dalam isi. `src/lib/storage/status.mts` membacanya untuk server, browser, dan skrip cadangan, sehingga layanan yang sedang sibuk tidak disangka berkas yang salah atau hilang.
- `serverActions.bodySizeLimit` di `next.config.ts` diperketat menjadi **`2mb`** karena Server Actions hanya menerima metadata dan tiket unggah (bukan payload biner besar), sehingga aman dari penyalahgunaan memori dan sepenuhnya kompatibel dengan batas 4,5 MB Vercel Functions.
- Skrip `npm run check:media-formats` memverifikasi daftar format, `next.config.ts`, dan `src/proxy.ts`. Jenis berkas yang diterima bucket dan tabel dicocokkan dengan daftar yang sama oleh `tests/database/rules.suite.ts`.

> **Catatan batas platform:** Paket Supabase Free membatasi ukuran global 50 MB per file. Di paket Pro, naikkan *Global file size limit* di dasbor Supabase, `UPLOAD_LIMITS`, `file_size_limit` di `database/definitions/30_storage.sql`, dan `SHARE_MAX_FILE_BYTES` di `public/sw.js` bersama-sama. Karena file biner diunggah langsung ke Storage, batas 4,5 MB Vercel Functions tidak menghalangi foto resolusi tinggi maupun GIF animasi besar.

---

## 6. Keamanan berlapis

- **Row Level Security (RLS) ketat** — Peramban tidak pernah membuka database dan tidak memegang kunci apa pun; semua bacaan dan penulisan lewat server. Halaman publik memakai akun `web_reader`, yang hanya dapat membaca kolom publik dari baris yang telah disetujui/terbit. Akun admin, pengunjung, kuota, dan daftar blokir IP tertutup baginya. Peran Data API bawaan Supabase tidak diberi hak di database baru; di database yang diadopsi, haknya dibiarkan seperti semula supaya situs versi lama tetap berjalan selama pembaruan.
- **Karantina media publik** — Kiriman publik masuk lebih dulu ke bucket privat `media-inbox` dan baru dipindahkan ke bucket publik `media` ketika disetujui moderator. Lagu yang diunggah saat membuat Pin mengikuti pola yang sama: bucket privat `music-inbox` dan `music_tracks.pending_media_id`, lalu pindah ke `music` saat Pin-nya disetujui. Lihat [alur hidup sebuah Pin](#alur-hidup-sebuah-pin).
- **Verifikasi magic-bytes** — Signature biner awal setiap objek diverifikasi ulang langsung dari byte di Storage saat finalisasi (`src/lib/uploads/verify.ts`), tidak mempercayai klaim MIME atau ekstensi dari klien.
- **Rate-limit atomik di Postgres** — Pembatasan laju permintaan (`src/lib/security/rate-limit.ts`) dijalankan secara atomik di database sehingga konsisten di lingkungan serverless multi-instance. Aksi publik memeriksa kuota dan blokir IP dalam satu kueri, dan ditolak bila keduanya tidak bisa dipastikan (*fail-closed*).
- **Content-Security-Policy (CSP) & header keamanan** — `next.config.ts` menetapkan header keamanan ketat termasuk `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, dan `Permissions-Policy`.
- **Autentikasi & sesi admin** — Password di-hash menggunakan `scrypt` berparameter OWASP (`N=32768, r=8, p=1`) dengan dukungan verifikasi mundur untuk hash lama; `getCurrentAdmin()` di-deduplikasi per request lewat `React.cache()`; sesi disimpan di cookie `HttpOnly`, `Secure`, `SameSite=Lax` bertanda tangan HMAC dengan rahasia sesi, sementara `DEVICE_COOKIE` dipertahankan saat logout agar perangkat pemilik tetap terlindungi dari lockout brute-force. Mengganti password atau menonaktifkan akun langsung mencabut sesi aktif di semua perangkat via `session_version`.
- **Rahasia situs (`src/lib/secrets/`)**: rahasia sesi dan kunci notifikasi perangkat dibuat acak saat database disiapkan, lalu disimpan di tabel `openweb.secrets`. Pemilik situs tidak perlu membuatnya, dan nilai di environment tetap didahulukan. Hanya akun `web_writer` yang bisa membaca tabel itu.
- **Kunci unggahan (`src/lib/storage/`)**: dipasang Owner di **Pengaturan → Unggahan**, dan dicoba ke Supabase sebelum disimpan. Panel tidak pernah menampilkannya lagi. Hanya folder ini yang memakainya, dan lint menolak pemakaiannya di tempat lain. Alamat berkas dipisah di `address.mts` tanpa kunci, karena dipakai juga oleh browser dan `next.config.ts`.
- **Header IP tepercaya (`TRUSTED_PROXY`)** — Pembacaan header proxy pada deployment mandiri hanya aktif bila `TRUSTED_PROXY` dikonfigurasi eksplisit (`cloudflare`, `x-real-ip`, atau `x-forwarded-for`), mencegah pemalsuan IP.
- **Minimisasi & retensi data (`src/lib/security/maintenance.ts`)** — Alamat IP dan metadata perangkat pada log pengunjung, komentar, pesan, dan media dibersihkan/dianonimkan otomatis setelah **180 hari** (`DATA_RETENTION_DAYS`), serta tiket unggah yatim disapu berkala.

---

## 7. SEO, Feed, dan Open Graph

- **Pusat metadata (`src/lib/seo/index.ts`)** — `buildPageMetadata` menyusun judul, deskripsi, canonical URL, robots, Open Graph, dan Twitter Card secara seragam untuk seluruh halaman.
- **Kartu sosial otomatis (`src/lib/og/card.tsx` + `/api/og/*`)** — Beranda (`/api/og`), artikel (`/api/og/blog/[slug]`), profil anggota (`/api/og/anggota/[slug]`), album (`/api/og/album/[slug]`), Pin (`/api/og/pin/[id]`, sekaligus thumbnail video), dan Kilas Balik (`/api/og/kilas-balik`) dirender otomatis berukuran `1200×630` menggunakan warna tema serta logo situs. `robots.txt` mengizinkan `/api/og` walau `/api/` diblokir, agar crawler dan pratinjau tautan bisa mengambil kartu ini.
- **Judul & deskripsi Pin (`src/lib/seo/media.ts`)** — Pin tanpa judul/caption mendapat judul unik: urutan stabil di album (`Foto ke-3 · Nama Album`, dihitung dari yang paling awal diunggah), atau jenis, kategori, pengunggah, tanggal, dan jam. Halaman, metadata, kartu sosial, dan sitemap memakai fungsi yang sama lewat `getPinAlbum` (`src/lib/data/sql/albums.ts`).
- **Structured data (`src/lib/seo/structured-data.ts`)** — Menghasilkan JSON-LD `WebSite`, `Organization`, `Article`, `ProfilePage`, `Event`, `ImageObject`/`VideoObject` (Pin), dan `BreadcrumbList`.
- **Sitemap Pin** — Pin video punya entri `<video:video>`; `<lastmod>` memakai kolom `media.updated_at` (hanya berubah saat isi pin berubah, bukan saat disematkan). Generator sitemap Next tidak meng-escape nilai, jadi URL dan teks di-escape lewat `src/lib/seo/xml.ts` (dipakai juga oleh `/feed.xml`).
- **Endpoint otomatis, PWA, & revalidasi** — `/sitemap.xml`, `/robots.txt`, `/feed.xml` (RSS 2.0 lengkap dengan author & cover enclosure), `/feed.json` (JSON Feed 1.1), `/manifest.webmanifest`, dan `/ads.txt` dibuat dinamis dari konfigurasi situs, lalu disegarkan lewat `src/lib/seo/revalidate.ts` setiap konten publik berubah. Service Worker tunggal (`public/sw.js`) melakukan precache `/offline` dan menangani Web Share Target lengkap (`files`, `title`, `text`) langsung ke `/buat`.

---

## 8. Database

Seluruh struktur database berasal dari folder `database/`, dan situs membacanya langsung lewat PostgreSQL. Berkas foto, video, dan lagu tetap di Supabase Storage.

| Bagian | Tempat | Isi |
| :--- | :--- | :--- |
| Migrasi | `database/migrations/` | Tabel, constraint, dan indeks. Dijalankan berurutan, sekali saja, dan tidak pernah diubah setelah dirilis. |
| Definisi | `database/definitions/` | Pemicu, hak akses, dan bucket. Boleh ditulis ulang; dijalankan lagi setiap kali isinya berubah. |
| Jembatan versi lama | `database/legacy-schema.sql` | Skema terakhir sebelum migrasi ada (1.5 ke bawah). Hanya dijalankan sekali, saat mengadopsi database yang sudah berisi. |
| Mesin | `scripts/database/` | Migrasi, cadangan, pemulihan, dan pembuat tipe. Hanya memakai sesi `query`/`exec`, jadi sama untuk server sungguhan dan database uji. |
| Koneksi situs | `src/lib/db/` | `readDb()` untuk halaman publik dan `writeDb()` untuk panel kelola dan aksi server, dengan tipe yang dibuat dari migrasinya. |
| Kueri situs | `src/lib/data/sql/`, `src/lib/admin/sql/` | Bacaan publik dan bacaan panel kelola, ditulis dengan Kysely. |
| Perubahan data | `src/lib/store/` | Satu fungsi untuk setiap pekerjaan, dijalankan dalam satu transaksi. |

### Menyiapkan dan memperbarui

`npm run db:migrate` menyamakan database dengan foldernya. Database kosong disiapkan dari nol, database versi lama diadopsi, dan yang sudah dikenal hanya menerima yang belum pernah dijalankan.

- **Satu nilai wajib.** `src/lib/setup.mts` berjalan sebelum situs dibangun atau dinyalakan. Tanpa `DATABASE_URL`, situs berjalan di mode demo. Alamat penyimpanan berkasnya dibaca dari nilai itu juga. Situs versi lama yang belum mengisinya ditolak, supaya situs yang sudah berisi tidak tayang dengan data demo.
- **Database kosong disiapkan sendiri** oleh `npm run dev` dan `npm run build`, karena belum ada yang bisa rusak. Di luar Vercel, database yang sudah berisi tidak pernah diubah tanpa `-- --apply`.
- **Otomatis di Vercel.** `npm run build` menerapkannya sebelum situs yang tayang dibangun. Tandanya `VERCEL_ENV=production`, yang hanya terbaca bila *Enable access to System Environment Variables* aktif di proyeknya; tanpa itu build hanya memeriksa. Bila gagal, build-nya batal dan versi sebelumnya tetap tayang. Build lain dan `npm run dev` hanya memeriksa, lalu menyebut perintah yang perlu dijalankan.
- **Satu transaksi.** Semuanya diterapkan atau tidak sama sekali. Tanpa `-- --apply`, hasilnya dibatalkan di akhir.
- **Database lama diadopsi, bukan dibuat ulang.** Isi setiap tabel diberi sidik sebelum dan sesudah jembatan dijalankan. Kolom yang boleh dirapikan jembatan disebutkan satu per satu; perubahan lain membatalkan semuanya.
- **Tabel baru wajib dikunci.** Migrasi ditolak bila ada tabel situs tanpa row level security.

### Saat situs berjalan

- **Dua akun terbatas.** `web_reader` hanya membaca kolom publik dari baris yang sudah terbit, jadi kueri yang lupa menyaring status tetap tidak membocorkan apa pun. `web_writer` mengubah isi, tetapi tidak strukturnya. Sandinya diturunkan dari sandi di `DATABASE_URL`, jadi tidak perlu disimpan di mana pun. Setelah sandi itu diganti, kedua akun mengikutinya hanya bila diminta (`--new-password`) atau saat build situs yang tayang di Vercel, karena situs yang masih memakai alamat lama langsung terputus.
- **Transaksi pendek.** Isinya hanya kueri. Memindahkan berkas, mengirim notifikasi, dan mengunggah dilakukan di luar, supaya baris tidak terkunci menunggu jaringan.
- **Sambungan untuk fungsi serverless.** `src/lib/db/pool.ts` memakai Transaction pooler, membuang sambungan yang tertidur bersama fungsinya, dan mengulang penyambungan yang gagal. Sertifikat server selalu diperiksa. Bila akunnya ditolak, percobaannya berhenti dua menit, karena pooler dapat memblokir login seluruh project setelah beberapa kegagalan.
- **Nilai turunan diisi pemicu.** `content_text` dan `reading_minutes` mengikuti isi artikel, sehingga daftar kartu tidak menarik `content_html` penuh. Pencarian memakai indeks kata berbahasa Indonesia lebih dulu, baru potongan kata.

### Yang menjaganya

- **Tes di dua versi.** `tests/database/` menjalankan semuanya di PostgreSQL 17 dan 19 sebagai pemilik tanpa hak superuser, seperti di Supabase. `tests/database/pooler.ts` menirukan Transaction pooler lewat jaringan, lengkap dengan pemeriksaan sandi dan pemblokirannya.
- **Aturan kembar dicocokkan.** Batas, jenis berkas, dan pilihan yang dijaga database sekaligus kodenya dibandingkan di `tests/database/rules.suite.ts`, jadi isian yang lolos formulir tidak gagal saat disimpan.
- **Cadangan bisa dipulihkan lintas versi.** Setiap baris dibaca ulang dan dibandingkan sebelum pemulihan disimpan.
- **CI** menjalankan `npm run lint`, tiga pemeriksaan `check:*`, `npm run test:unit`, `npm run build`, `npm run typecheck`, dan `npm run audit:prod`. `npm run test:e2e` (Playwright + `@axe-core/playwright`) tersedia untuk audit runtime dan WCAG 2.2 AA terang/gelap secara lokal.

---

## 9. Catatan versi dependensi

Seluruh paket dijaga pada rilis terbaru yang kompatibel, dengan tiga penahanan yang disengaja:

- **TypeScript `6.0.x`** — `typescript-eslint` saat ini mensyaratkan `typescript <6.1.0`, dan `scripts/check-media-formats.mjs` memakai JavaScript Compiler API (`ts.transpileModule`) yang belum disertakan pada paket native TypeScript 7.
- **ESLint `9.x`** — `eslint-config-next` 16 masih bergantung pada plugin React/JSX-a11y/Import yang belum merilis dukungan penuh untuk ESLint 10.
- **`pglite-17` (PGlite `0.4.x`)** — berisi PostgreSQL 17, versi yang dipakai Supabase. Uji database juga berjalan di PGlite terbaru (PostgreSQL 19).
