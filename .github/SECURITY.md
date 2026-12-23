# Kebijakan Keamanan

Keamanan pengguna Ruang Bersama adalah prioritas. Terima kasih telah membantu
menjaga proyek ini tetap aman.

## Versi yang didukung

Perbaikan keamanan hanya dirilis untuk versi minor terbaru.

| Versi | Didukung |
| --- | --- |
| 1.5.x | ✅ |
| < 1.5 | ❌ |

## Melaporkan celah keamanan

**Jangan laporkan celah keamanan melalui issue, discussion, atau pull request
publik.**

Laporkan secara privat melalui
[GitHub Security Advisories](https://github.com/diasera/openweb/security/advisories/new)
(tab **Security → Report a vulnerability**).

Sertakan sebanyak mungkin informasi berikut:

- Jenis celah (mis. XSS, SQL injection, bypass RLS, kebocoran sesi admin).
- Lokasi file/route yang terdampak beserta commit atau versi.
- Langkah reproduksi atau proof-of-concept.
- Dampak yang mungkin terjadi dan konfigurasi khusus yang dibutuhkan.

## Yang dapat kamu harapkan

| Tahap | Target waktu |
| --- | --- |
| Konfirmasi laporan diterima | 3 hari kerja |
| Penilaian awal & tingkat keparahan | 7 hari kerja |
| Perbaikan dirilis (tergantung keparahan) | secepatnya, maks. 90 hari |

Kami akan mengabarimu selama proses berlangsung dan mencantumkan namamu di
catatan rilis (bila kamu berkenan) setelah perbaikan dipublikasikan.

## Cakupan

Termasuk cakupan:

- Kode di repository ini (`src/`, `database/`, `scripts/`, `public/sw.js`).
- Kebijakan RLS, hak akses, dan bucket Storage yang didefinisikan di `database/`.

Di luar cakupan:

- Celah pada layanan pihak ketiga (Supabase, Vercel, dsb.) — laporkan langsung
  ke penyedianya.
- Instalasi yang salah konfigurasi oleh pemiliknya (mis. kunci rahasia Supabase
  yang terekspos, `TRUSTED_PROXY` yang tidak sesuai).
- Serangan yang memerlukan akses fisik ke perangkat atau akun owner.

## Praktik keamanan bagi pemilik instalasi

- Jangan pernah commit `.env` atau membagikan `DATABASE_URL`: nilainya membuka
  seluruh data situs, termasuk rahasia yang disimpan di database. Ganti sandi
  dan kunci yang pernah terekspos, termasuk di riwayat Git; caranya ada di
  [Mengganti sandi dan rahasia](../docs/CONFIGURATION.md#mengganti-sandi-dan-rahasia).
- Buat akun Owner segera setelah situs tayang. Pendaftar pertama menjadi
  pemiliknya.
- Di luar Vercel, jalankan `npm run db:migrate -- --apply` setiap memperbarui
  aplikasi agar hak akses terbaru ikut terpasang. Build situs yang tayang di
  Vercel melakukannya sendiri.
- Setelah pindah dari versi 1.5 ke bawah, nonaktifkan kunci `anon` dan
  `service_role` lama di dasbor Supabase. Aplikasi ini tidak memakainya lagi.
- Folder `cadangan/` hasil `npm run db:backup` memuat data pribadi pengunjung.
  Simpan di tempat aman dan jangan dibagikan.
- Biarkan `TRUSTED_PROXY` kosong kecuali origin hanya menerima trafik dari
  proxy tepercaya.
- Selalu perbarui ke versi terbaru.

Ringkasan mekanisme keamanan aplikasi tersedia di bagian
[Keamanan](../docs/ARCHITECTURE.md#6-keamanan-berlapis) pada dokumentasi arsitektur.
