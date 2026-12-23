# Merawat situs

## Daftar isi

- [Memperbarui aplikasi](#memperbarui-aplikasi)
- [Pindah dari versi 1.5 ke bawah](#pindah-dari-versi-15-ke-bawah)
- [Mencadangkan database](#mencadangkan-database)

Cara mengganti sandi dan rahasia ada di
[CONFIGURATION.md](./CONFIGURATION.md#mengganti-sandi-dan-rahasia).

## Memperbarui aplikasi

Perubahan database ikut di dalam kodenya.

- **Di Vercel**, build situs yang tayang menerapkannya sendiri, selama **Enable
  access to System Environment Variables** di halaman Environment Variables
  aktif. Bila gagal, build-nya batal dan versi sebelumnya tetap tayang.
- **Di tempat lain**, `npm run dev` dan `npm run build` memberi tahu bila ada
  yang belum diterapkan. Terapkan dengan:

  ```bash
  npm run db:migrate -- --apply
  ```

Tanpa `-- --apply`, perintah itu hanya uji coba dan tidak menyimpan apa pun.

## Pindah dari versi 1.5 ke bawah

Database yang sudah berisi tetap dipakai, dan foto serta lagunya tidak berpindah
tempat. Yang berganti hanya cara situs menghubunginya. Tidak ada yang berubah di
sana sebelum langkah keempat.

1. Isi `DATABASE_URL` di `.env`. Nilai lama lainnya boleh dibiarkan.
2. Buat cadangan: `npm run db:backup -- --photos`.
3. Uji coba: `npm run db:migrate`. Semuanya dijalankan lalu dibatalkan, dan
   laporannya menyebut apa yang akan berubah.
4. Simpan: `npm run db:migrate -- --apply`. Isi setiap tabel dibandingkan sebelum
   dan sesudahnya. Kolom yang dirapikan disebutkan satu per satu, dan perubahan
   lain membatalkan semuanya. Situs versi lama tetap bisa berjalan di database
   ini.
5. Tambahkan `DATABASE_URL` di Vercel, lalu deploy versi baru.
6. Pasang kunci unggahan di **Pengaturan → Unggahan**. Sampai kuncinya terpasang,
   unggahan baru ditolak; halaman dan foto yang sudah ada tidak terpengaruh.
7. Setelah versi baru berjalan baik, hapus `NEXT_PUBLIC_SUPABASE_ANON_KEY` dan
   `SUPABASE_SERVICE_ROLE_KEY` dari Vercel, lalu nonaktifkan kunci lamanya di
   dasbor Supabase (**Settings → API Keys**).

## Mencadangkan database

Paket gratis Supabase tidak membuat cadangan otomatis, jadi simpan salinannya
sendiri secara berkala:

```bash
npm run db:backup                 # seluruh tabel
npm run db:backup -- --photos     # ditambah foto, video, dan lagu
```

Hasilnya tersimpan di folder `cadangan/`, yang tidak ikut ke Git karena memuat
data pribadi pengunjung.

Untuk mengembalikannya, jalankan `npm run db:restore -- cadangan/<tanggal>`.
Perintah ini memeriksa cadangannya dulu, dan baru menyimpan bila ditambah
`--apply`.
