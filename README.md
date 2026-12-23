<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/brand/header-dark.svg">
    <img src="./docs/brand/header-light.svg" alt="Ruang Bersama" width="700">
  </picture>
</h1>

**Situs komunitas yang kamu punya sendiri.**<br>
Galeri, blog, agenda, dan profil anggota di satu tempat, diatur dari panel admin tanpa menulis kode.

[![CI](https://github.com/diasera/openweb/actions/workflows/ci.yml/badge.svg)](https://github.com/diasera/openweb/actions/workflows/ci.yml)
[![Versi](https://img.shields.io/github/package-json/v/diasera/openweb?label=versi&color=d9362a)](./CHANGELOG.md)
[![Lisensi MIT](https://img.shields.io/github/license/diasera/openweb?label=lisensi&color=1f5c6b)](./LICENSE)

[**Lihat demo**](https://mbsc.my.id) ·
[**Coba di komputermu**](#coba-di-komputermu) ·
[**Pasang di internet**](#pasang-di-internet) ·
[**Ikut membangun**](#ikut-membangun) ·
[English](./README.en.md)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/overview-dark.webp">
  <img src="./docs/screenshots/overview-light.webp" alt="Beranda Ruang Bersama di laptop, dan halaman sebuah Pin di ponsel" width="100%">
</picture>

</div>

## Untuk siapa

Foto kegiatan biasanya tercecer di grup obrolan, lalu hilang bersama ponsel lama. Ruang Bersama memberi kelas, sekolah, himpunan, dan komunitas hobi tempat yang tidak ikut hilang: alamat sendiri, data sendiri, dan tampilan yang bisa diubah sesuka hati.

Versi yang sudah dipakai sungguhan bisa dilihat di [mbsc.my.id](https://mbsc.my.id), situs sebuah kelas kuliah.

## Yang ada di dalamnya

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/gallery.webp" alt="Galeri dengan sembilan Pin, bisa disaring menurut kategori dan bentuk">
      <p><strong>Galeri</strong><br>Sampai 10 foto dan video per Pin, lengkap dengan lagu dan tag anggota. Kiriman pengunjung baru tampil setelah disetujui.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/pin.webp" alt="Halaman Pin di tema gelap, dengan latar yang mengikuti warna gambarnya">
      <p><strong>Halaman Pin</strong><br>Latarnya mengambil cahaya dari gambar yang sedang dibuka. Geser untuk berpindah ke Pin berikutnya.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/settings.webp" alt="Panel Pengaturan dengan pilihan gaya tampilan dan warna">
      <p><strong>Panel admin</strong><br>Nama, logo, warna, menu, dan seluruh isi situs diatur dari sini. Ada lima gaya tampilan siap pakai.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/phones.webp" alt="Beranda, galeri, dan pesan anonim di ponsel">
      <p><strong>Di ponsel</strong><br>Bisa dipasang ke layar utama, menerima foto dari menu Bagikan, dan mengirim notifikasi.</p>
    </td>
  </tr>
</table>

<details>
<summary><strong>Daftar lengkapnya</strong></summary>

**Untuk pengunjung**

- Pencarian cepat lintas foto, artikel, agenda, dan anggota dengan `Ctrl K` atau `/`.
- Blog dengan daftar isi otomatis, blok sorotan, reaksi, dan sebutan anggota.
- Agenda dengan hitung mundur, peta lokasi, dan ekspor ke kalender.
- Profil anggota, kartu anggota 3D dengan kode QR, dan Buku Angkatan.
- Pesan anonim, galeri 3D, pemutar musik, dan Kilas Balik setiap tahun.
- Kartu Story 9:16 untuk membagikan Pin, artikel, acara, dan pesan.

**Untuk pengelola**

- Moderasi foto, komentar, dan pesan, dengan pemblokiran pengirim.
- Editor foto di peramban: potong, putar, koreksi warna, dan konversi HEIC otomatis.
- Beberapa admin dengan izin yang berbeda.
- Pengumuman ke perangkat pengunjung, catatan kunjungan, dan pengaturan SEO.
- Cadangan dan pemulihan database lengkap dengan fotonya.

**Untuk pengembang**

- Database, hak akses, dan rahasianya disiapkan sendiri dari satu baris pengaturan.
- Halaman publik memakai akun database yang hanya bisa membaca isi yang sudah terbit.
- Tes berjalan di PostgreSQL 17 dan 19, ditambah audit WCAG 2.2 AA di tema terang dan gelap.

</details>

## Coba di komputermu

Kamu hanya butuh [Node.js](https://nodejs.org) 24 LTS (minimal 22.18). Tidak perlu akun apa pun.

```bash
git clone https://github.com/diasera/openweb.git
cd openweb
npm install
npm run dev
```

Buka <http://localhost:3000>. Situsnya menyala dengan isi contoh, jadi semua halaman publik langsung bisa dijelajahi.

### Pakai database sendiri

Cukup satu baris.

1. Buat project gratis di [Supabase](https://supabase.com/dashboard) dan simpan sandi databasenya.
2. Salin `.env.example` menjadi `.env`. Isi `DATABASE_URL` dengan alamat pooler dari tombol **Connect** di dasbornya, lalu ganti `[YOUR-DATABASE-PASSWORD]`, termasuk kurungnya, dengan sandi tadi.

   ```dotenv
   DATABASE_URL=postgresql://postgres.abcdefgh:sandi-database@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
   ```

3. Jalankan `npm run dev`. Database yang masih kosong disiapkan saat itu juga: tabel, hak akses, tempat foto, dan kunci rahasianya.
4. Buka **Profil** dan buat akun **Owner**. Dasbornya menuntun langkah berikutnya, termasuk mengaktifkan unggahan foto.

Pengaturan lain semuanya opsional dan dijelaskan di [`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md).

## Pasang di internet

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdiasera%2Fopenweb&project-name=ruang-bersama&repository-name=ruang-bersama&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D)

Tombol ini menyalin repository ke akunmu, membuatkan database Supabase, dan memasang alamatnya sendiri.

Databasenya sudah ada, atau ingin mengikuti pembaruan repository ini?

1. **Fork** repository ini, lalu impor di [vercel.com/new](https://vercel.com/new).
2. Isi satu **Environment Variable**: `DATABASE_URL`, nilainya sama dengan di [komputermu](#pakai-database-sendiri).
3. Klik **Deploy**. Build ini juga menyiapkan databasenya bila masih kosong.

Setelah situsnya tayang:

1. Buka tab **Profil** dan buat akun Owner. Lakukan segera, karena pendaftar pertama menjadi pemilik situsnya.
2. Isi alamat situs di **Pengaturan → SEO**, supaya sitemap, feed, dan kartu tautan memakai domainmu.
3. Centang **Enable access to System Environment Variables** di halaman **Environment Variables**, supaya pembaruan berikutnya menerapkan perubahan databasenya sendiri.
4. Dekatkan server dengan databasenya: di **Settings → Functions → Function Regions**, pilih wilayah yang sama dengan project Supabase, lalu deploy ulang. Bawaannya Washington, D.C.

**Server sendiri:** isi `DATABASE_URL`, lalu jalankan `npm run build && npm run start`. Di balik reverse proxy, baca dulu [`TRUSTED_PROXY`](./docs/CONFIGURATION.md#nilai-opsional).

Cara memperbarui, mencadangkan, dan pindah dari versi lama ada di [`docs/MAINTENANCE.md`](./docs/MAINTENANCE.md).

## Cara kerjanya

```mermaid
flowchart LR
  P([Pengunjung]) --> N[Next.js]
  A([Pengelola]) --> N
  N -- "hanya isi yang sudah terbit" --> B[(PostgreSQL)]
  N -- "izin untuk satu berkas" --> P
  P -- "foto dan video" --> S[(Penyimpanan)]
```

Peramban tidak pernah memegang kunci database maupun penyimpanan. Setiap unggahan mendapat izin untuk satu berkas saja, lalu menunggu di tempat tertutup sampai disetujui.

| Bagian | Dibangun dengan |
| :--- | :--- |
| Kerangka | Next.js 16, React 19, TypeScript 6 |
| Tampilan | Tailwind CSS 4, Motion, Three.js |
| Data | PostgreSQL lewat Kysely, berkas di Supabase Storage |
| Artikel | TipTap 3 |
| Pengujian | Vitest, Playwright, axe-core, PGlite |

Peta modul, alur unggahan, dan keputusan desainnya dijelaskan di [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## Ikut membangun

Kontribusi pertama tidak harus kode. Yang paling dibutuhkan sekarang:

- **Uji di perangkatmu.** Tes otomatis hanya berjalan di Chrome. Laporan dari Safari, Firefox, dan ponsel lama sangat membantu.
- **Panduan pasang di luar Vercel.** Situsnya juga berjalan di server Node.js biasa, tetapi langkahnya belum ditulis per layanan.
- **Dokumentasi berbahasa Inggris.** Baru README yang sudah diterjemahkan.
- **Antarmuka multibahasa.** Teksnya masih berbahasa Indonesia semua. Bicarakan dulu lewat issue, karena menyentuh banyak berkas.

Mode demo cukup untuk mengerjakan hampir semua tampilan. Mulai dari [panduan berkontribusi](./.github/CONTRIBUTING.md), atau [buka issue](https://github.com/diasera/openweb/issues/new/choose) untuk bertanya.

## Dukung proyek ini

Ruang Bersama gratis dan berlisensi MIT. Kamu bisa membantunya dengan:

- memberi bintang di repository ini, supaya lebih mudah ditemukan komunitas lain;
- [menceritakan situsmu](https://github.com/diasera/openweb/issues/new?template=showcase.yml) yang memakai Ruang Bersama;
- [menjadi sponsor atau mitra](https://github.com/diasera/openweb/issues/new?template=partnership.yml), untuk perorangan maupun lembaga.

## Lisensi

[MIT](./LICENSE). Ilustrasi contoh dan logonya digambar khusus untuk proyek ini. Pustaka, font, dan aset pihak ketiga beserta lisensinya dicantumkan di [`THIRD_PARTY_NOTICES.md`](./.github/THIRD_PARTY_NOTICES.md).

Merek layanan yang disebut di sini milik pemegang haknya masing-masing. Proyek ini independen dan tidak berafiliasi dengan pihak mana pun.
