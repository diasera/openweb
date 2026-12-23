# Panduan Berkontribusi

Terima kasih sudah tertarik membantu **Ruang Bersama**. Laporan bug, perbaikan
kalimat, hasil uji di ponselmu, dan pull request besar sama-sama berguna.

Issue dan pull request boleh ditulis dalam bahasa Indonesia atau Inggris. Dengan
berpartisipasi, kamu setuju mengikuti [Kode Etik](./CODE_OF_CONDUCT.md).

## Daftar isi

- [Kontribusi pertama](#kontribusi-pertama)
- [Uji tampilan di perangkat sendiri](#uji-tampilan-di-perangkat-sendiri)
- [Menyiapkan lingkungan](#menyiapkan-lingkungan)
- [Perintah](#perintah)
- [Aturan pengembangan](#aturan-pengembangan)
- [Alur kerja pull request](#alur-kerja-pull-request)
- [Pesan commit](#pesan-commit)
- [Perubahan database](#perubahan-database)
- [Rilis dan versi](#rilis-dan-versi)

## Kontribusi pertama

| Punya waktu | Yang bisa dikerjakan |
| --- | --- |
| Lima menit | Buka demo di ponselmu dan [laporkan yang terasa janggal](#uji-tampilan-di-perangkat-sendiri). |
| Setengah jam | Perbaiki kalimat, tautan, atau langkah yang membingungkan di dokumentasi. |
| Satu sore | Ambil [issue untuk pemula](https://github.com/diasera/openweb/labels/good%20first%20issue), atau tulis panduan memasang situs ini di layanan yang kamu pakai. |
| Lebih lama | [Usulkan fitur](https://github.com/diasera/openweb/issues/new?template=feature_request.yml) dan kerjakan setelah arahnya disepakati. |

Untuk perubahan besar, bicarakan dulu lewat issue supaya waktumu tidak terbuang.
Celah keamanan **jangan** dibuka sebagai issue; ikuti [SECURITY.md](./SECURITY.md).

## Uji tampilan di perangkat sendiri

Kamu bisa ikut menguji lewat [demo publik](https://mbsc.my.id). Untuk memeriksa
perubahan yang belum dirilis, gunakan versi lokal dalam mode demo dengan
`npm run build` lalu `npm run start`.

1. Catat pilihan **Tampilan Spasial** di **Profil**. Buka beranda, lalu langsung
   gulir ke bagian **Sorotan galeri** dan kembali ke atas. Perhatikan apakah
   halaman lambat muncul, gulir tersendat, atau tombol lambat merespons.
2. Di **Galeri**, coba tampilan spasial, pindah satu kartu dan pilih **Buka Pin**.
   Di **Anggota**, pilih **Buku Angkatan**, buka kartu ID lalu pilih **Tampilkan QR**.
3. Bandingkan dengan **Tampilan Spasial** dimatikan. Muat ulang sebelum setiap
   percobaan. Dalam mode hemat, pratinjau kartu, navigasi dan kode QR tetap
   tersedia tanpa WebGL. Setelah selesai, kembalikan pilihan awal.

Jika ada masalah, [kirim laporan](https://github.com/diasera/openweb/issues/new?template=bug_report.yml)
dengan model perangkat, versi peramban, halaman, mode tampilan, dan langkah
yang memicu masalah. Bedakan kunjungan pertama dari kunjungan berikutnya.
Samarkan data pribadi dan kode QR sebelum membagikan rekaman.

## Menyiapkan lingkungan

Persyaratan: Node.js 24 LTS (lihat `.nvmrc`; 22.18+ didukung) dan npm 11.

```bash
git clone https://github.com/<username>/openweb.git
cd openweb
npm install
npm run dev
```

Tanpa berkas `.env`, aplikasi berjalan memakai data demo. Untuk menguji fitur
yang menulis data, buat project Supabase khusus percobaan, lalu ikuti bagian
[Pakai database sendiri](../README.md#pakai-database-sendiri) di README.

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Menyiapkan database yang masih kosong, lalu menjalankan server pengembangan di `http://localhost:3000`. |
| `npm run build` | Membangun versi produksi. Di Vercel, build situs yang tayang lebih dulu menerapkan perubahan database. |
| `npm run start` | Menjalankan hasil `build`. |
| `npm run lint` | Memeriksa gaya dan kualitas kode. |
| `npm run typecheck` | Memeriksa tipe TypeScript. |
| `npm run check:media-formats` | Memastikan daftar format media dan batas badan permintaan server selaras. |
| `npm run check:share-target` | Memastikan pengaturan menu Bagikan selaras dengan `public/sw.js`. |
| `npm run check:types` | Memastikan tipe database di `src/lib/db/` mengikuti folder `database/`. |
| `npm run test:unit` | Menjalankan semua tes unit dan tes database, di PostgreSQL 17 dan 19. |
| `npm run test:e2e` | Menjalankan tes peramban dan audit WCAG 2.2 AA terhadap hasil `build` mode demo. |
| `npm run audit:prod` | Memeriksa celah keamanan pada dependensi produksi. |
| `npm run db:migrate` | Uji coba menyiapkan atau memperbarui database; menyimpan hanya dengan `-- --apply`. |
| `npm run db:types` | Membuat ulang tipe TypeScript dari migrasi. |
| `npm run db:backup` | Menyimpan salinan seluruh tabel ke `cadangan/`; tambahkan `-- --photos` untuk berkasnya juga. |
| `npm run db:restore -- <folder>` | Memeriksa cadangan, lalu memulihkannya bila ditambah `--apply`. |

## Aturan pengembangan

Repository ini memakai **Pola Sarang Laba-Laba**: logika inti dikumpulkan di
satu pusat, lalu dipakai ulang oleh banyak fitur. Penjelasan arsitektur
lengkapnya ada di [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md); ringkasannya:

1. **Cari sebelum membuat.** Sebelum menulis fungsi, komponen, atau file baru,
   cek apakah sudah ada yang bisa dipakai ulang atau diperluas.
2. **Tanpa kode ganda.** Bila logika yang sama muncul di lebih dari satu
   tempat, pindahkan ke satu pusat lalu panggil dari sana.
3. **Analisis sebelum mengubah.** Pahami alur fitur dan dampak perubahan;
   jangan copy-paste tanpa memahami kodenya.
4. **Letakkan sesuai kategori.**
   - `src/lib/` — logika, data, validasi, utilitas
   - `src/components/` — UI (`ui/` primitif, `public/` halaman publik,
     `admin/` panel admin)
   - `src/app/` — route, metadata, route handler
   - `database/` — struktur database: migrasi, pemicu, hak akses, dan bucket
   - `scripts/` — pemeriksaan otomatis dan perintah database
5. **Ikuti gaya sekitar.** Pakai token desain (`text-footnote`, `rounded-pin`,
   `text-tone-blue-text`, …) alih-alih nilai px/hex arbitrer. Token kustom baru
   juga didaftarkan di `src/lib/utils/cn.ts` agar tailwind-merge tidak
   membuangnya.
6. **Refactor dengan hati-hati.** Rapikan kode yang mulai berulang atau sulit
   dibaca, tetapi pastikan fitur lama tetap berjalan.

Bahasa dokumentasi, komentar kode, dan teks antarmuka adalah **Bahasa
Indonesia**.

## Alur kerja pull request

1. Fork repository, lalu buat branch dari `main`:
   `feat/filter-album`, `fix/upload-heic`, `docs/readme-deploy`, dst.
2. Buat perubahan sekecil dan sefokus mungkin — satu PR untuk satu tujuan.
3. Jalankan seluruh pemeriksaan kualitas secara lokal:

   ```bash
   npm run lint
   npm run check:media-formats
   npm run check:share-target
   npm run check:types
   npm run test:unit
   npm run build
   npm run typecheck
   npm run audit:prod
   ```

4. Perbarui dokumentasi (README/CHANGELOG) bila perilaku atau konfigurasi
   berubah. Tambahkan entri di bagian `[Unreleased]` pada
   [CHANGELOG.md](../CHANGELOG.md).
5. Buka pull request dan isi template-nya. Sertakan tangkapan layar untuk
   perubahan UI (terang **dan** gelap, mobile **dan** desktop bila relevan).

CI menjalankan pemeriksaan yang sama pada setiap pull request. PR baru digabung
setelah semuanya hijau dan sudah ditinjau. Untuk menguji interaksi halaman
publik, jalankan `npm run test:e2e` terpisah setelah build dalam mode demo.

## Pesan commit

Gunakan format [Conventional Commits](https://www.conventionalcommits.org/id/)
agar riwayat mudah dibaca dan CHANGELOG mudah disusun:

```text
<tipe>(<cakupan opsional>): <ringkasan singkat>
```

| Tipe | Kegunaan |
| --- | --- |
| `feat` | Fitur baru |
| `fix` | Perbaikan bug |
| `refactor` | Perubahan struktur tanpa mengubah perilaku |
| `perf` | Peningkatan performa |
| `docs` | Dokumentasi saja |
| `style` | Format kode/CSS tanpa perubahan logika |
| `test` | Menambah atau memperbaiki pemeriksaan |
| `chore` | Dependensi, konfigurasi, tooling |
| `ci` | Workflow GitHub Actions |

Contoh: `feat(galeri): filter berdasarkan kategori`,
`fix(upload): tolak file M4P dengan pesan jelas`.

## Perubahan database

Strukturnya dijelaskan di [bagian Database](../docs/ARCHITECTURE.md#8-database).

- **Tabel, kolom, constraint, dan indeks** ditulis sebagai berkas baru bernomor
  di `database/migrations/`. Migrasi yang sudah dirilis tidak pernah diubah.
- **Pemicu, hak akses, dan bucket** ada di `database/definitions/` dan harus
  aman dijalankan berulang kali. Tabel baru wajib dikunci di `20_access.sql`;
  migrasinya ditolak bila terlewat.
- Setelah itu jalankan `npm run db:types` untuk memperbarui tipenya.
- **Kueri** hanya ditulis di `src/lib/data/sql/` dan `src/lib/admin/sql/`
  (bacaan) serta `src/lib/store/` (perubahan), dan diuji di `tests/database/`.
  Batas atau pilihan yang dijaga database sekaligus kodenya dicocokkan di
  `rules.suite.ts`.
- **Jangan merusak versi yang sedang tayang.** Migrasi berjalan sebelum versi
  baru selesai dibangun, jadi selama beberapa menit versi lama memakai struktur
  yang baru. Tambahkan kolom dulu; hapus atau ganti namanya di rilis berikutnya,
  setelah tidak ada kode yang memakainya.
- `database/legacy-schema.sql` hanya untuk mengadopsi database versi 1.5 ke
  bawah dan tidak diubah lagi.

## Rilis dan versi

Proyek ini mengikuti [Semantic Versioning](https://semver.org/lang/id/):

- **MAJOR** — perubahan yang merusak kompatibilitas (mis. migrasi manual wajib).
- **MINOR** — fitur baru yang kompatibel; migrasi databasenya berjalan sendiri.
- **PATCH** — perbaikan bug tanpa fitur baru.

Pengelola memperbarui `version` di `package.json`, memindahkan entri
`[Unreleased]` di CHANGELOG ke versi baru, lalu mendorong tag `vX.Y.Z`. Halaman
rilisnya dibuat otomatis dari catatan itu.

---

Masih bingung? [Tanyakan saja](https://github.com/diasera/openweb/issues/new?template=question.yml).
Tidak ada pertanyaan yang terlalu sederhana.
