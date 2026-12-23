# Pengaturan

Situs hanya butuh satu nilai: `DATABASE_URL`. Semua yang lain di halaman ini
opsional. Biarkan kosong, dan situs memakai nilai bawaannya.

Di komputer sendiri, nilainya ditulis di berkas `.env`. Di Vercel, tempatnya di
halaman **Environment Variables** project. Berkas `.env.local` dari versi lama
tetap dibaca, dan isinya didahulukan dari `.env`.

## Daftar isi

- [Alamat database](#alamat-database)
- [Kunci unggahan](#kunci-unggahan)
- [Yang dibuat sendiri oleh situs](#yang-dibuat-sendiri-oleh-situs)
- [Nilai opsional](#nilai-opsional)
- [Mengganti sandi dan rahasia](#mengganti-sandi-dan-rahasia)

## Alamat database

Buka project di [dasbor Supabase](https://supabase.com/dashboard), klik
**Connect**, lalu salin alamat **Session pooler** atau **Transaction pooler**.

```dotenv
DATABASE_URL=postgresql://postgres.abcdefgh:sandi-database@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
```

- Ganti `[YOUR-DATABASE-PASSWORD]`, termasuk kurungnya, dengan sandi yang kamu
  pilih saat membuat project. Bila lupa, buat yang baru lewat **Reset database
  password** di jendela **Connect**.
- Di berkas `.env`, tanda `#` dan `$` pada sandi ditulis `%23` dan `%24`.
- Kedua pooler sama saja. Saat berjalan, situs selalu memakai Transaction pooler
  karena jalur itu muat untuk banyak pengunjung sekaligus.
- Alamat **Direct connection** hanya bisa dibuka lewat IPv6, jadi biasanya gagal
  dari Vercel dan jaringan rumah.

Nilai ini membuka seluruh data situs. Jangan commit berkas `.env`, dan jangan
kirim isinya ke siapa pun.

## Kunci unggahan

Foto, video, dan lagu disimpan di Supabase Storage, yang meminta kunci
tersendiri. Pasang sekali dari panel: masuk sebagai Owner, buka **Pengaturan →
Unggahan**, lalu ikuti tiga langkah di sana. Kuncinya diperiksa ke Supabase
sebelum disimpan dan langsung berlaku tanpa menyalakan ulang situs.

Sebelum kuncinya terpasang, semua halaman tetap berjalan. Formulir unggah
menjelaskan bahwa unggahannya belum aktif.

## Yang dibuat sendiri oleh situs

| Yang dibuat | Kapan | Disimpan di |
| :--- | :--- | :--- |
| Tabel, indeks, bucket, dan hak akses | Saat `npm run dev` atau `npm run build` menemukan database yang masih kosong | Database |
| Rahasia sesi, acak | Sekali, saat database disiapkan | Tabel `openweb.secrets` |
| Pasangan kunci notifikasi perangkat | Sekali, saat database disiapkan | Tabel `openweb.secrets` |
| Sandi dua akun database terbatas | Diturunkan dari sandi di `DATABASE_URL` | Hanya sidiknya, di database |
| Alamat penyimpanan berkas | Dibaca dari `DATABASE_URL` | Tidak disimpan |

Tabel `openweb.secrets` hanya terbuka untuk satu akun server. Akun yang mengambil
isi halaman publik tidak punya hak ke sana.

## Nilai opsional

Nilai berawalan `NEXT_PUBLIC_` ikut tertanam saat situs dibangun, jadi
mengubahnya butuh build atau deploy ulang.

| Variabel | Rahasia | Kegunaan | Bila kosong |
| :--- | :---: | :--- | :--- |
| `SUPABASE_SECRET_KEY` | **Ya** | Kunci unggahan (`sb_secret_…`) bila lebih suka menyimpannya di environment. Selama terisi, panel tidak bisa menggantinya. | Dipasang lewat [panel](#kunci-unggahan) |
| `AUTH_SECRET` | **Ya** | Rahasia sesi buatan sendiri, acak, minimal 32 karakter. | Dibuat otomatis |
| `NEXT_PUBLIC_SITE_URL` | Tidak | Alamat utama situs sebelum diisi di **Pengaturan → SEO**. | Domain dari Vercel, atau `http://localhost:3000` |
| `NEXT_PUBLIC_SITE_TIME_ZONE` | Tidak | Zona waktu [IANA](https://data.iana.org/time-zones/tzdb/zone1970.tab) untuk agenda dan *Kenangan hari ini*. | `Asia/Jakarta` |
| `TRUSTED_PROXY` | Tidak | Asal alamat IP pengunjung di server sendiri: `cloudflare`, `x-real-ip`, atau `x-forwarded-for`. Isi hanya bila proxy di depannya selalu menimpa header itu. | Vercel dikenali otomatis; di tempat lain alamat IP tidak dibaca |
| `TRUSTED_PROXY_HOPS` | Tidak | Jumlah proxy tepercaya di depan server, untuk `x-forwarded-for`. | `1` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` | Kunci privatnya | Pasangan kunci notifikasi perangkat milik sendiri. Dipakai hanya bila keduanya terisi. | Dibuat otomatis |
| `VAPID_SUBJECT` | Tidak | Kontak pengirim notifikasi perangkat, misalnya `mailto:admin@domainmu.id`. | Alamat situs |
| `NEXT_PUBLIC_SUPABASE_URL` | Tidak | Alamat project penyimpanan. Perlu hanya bila databasenya tidak di Supabase. | Dibaca dari `DATABASE_URL` |
| `POSTGRES_URL` | **Ya** | Pengganti `DATABASE_URL`. Dipasang sendiri oleh integrasi Supabase di Vercel. | `DATABASE_URL` yang dipakai |

## Mengganti sandi dan rahasia

### Sandi database

Buat sandi baru di dasbor Supabase, lalu sesuaikan tempat situsnya berjalan:

- **Vercel:** perbarui `DATABASE_URL` di sana, lalu deploy ulang. Build-nya ikut
  mengganti sandi kedua akun situs.
- **Server sendiri:** perbarui `.env`, jalankan perintah ini, lalu nyalakan ulang
  situsnya.

  ```bash
  npm run db:migrate -- --apply --new-password
  ```

Perbarui juga `.env` di komputermu. Begitu sandi akunnya diganti, situs yang masih
memakai alamat lama tidak bisa membuka database, jadi lakukan saat situs sepi.

### Kunci unggahan

Buat *Secret key* baru di dasbor Supabase, pasang di **Pengaturan → Unggahan**,
lalu hapus kunci lamanya di dasbor.

### Rahasia sesi

```bash
npm run db:migrate -- --apply --new-secret
```

Dalam lima menit semua orang keluar dan harus masuk lagi. Bila `AUTH_SECRET`
diisi, perintah ini tidak berpengaruh; ganti nilainya di environment.
