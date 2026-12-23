# Changelog

Semua perubahan penting pada proyek ini dicatat di file ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/),
dan proyek ini menganut [Semantic Versioning](https://semver.org/lang/id/).

## [Unreleased]

### Diubah

- **Perlu tindakan saat memperbarui.** Situs kini membaca dan menyimpan data langsung ke PostgreSQL, menggantikan Data API. Isi `DATABASE_URL` sebelum memperbarui, lalu pasang kunci unggahan di **Pengaturan → Unggahan**. `NEXT_PUBLIC_SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` tidak dipakai lagi. Database yang sudah berisi tetap dipakai apa adanya. Ikuti [cara pindah dari versi 1.5](./docs/MAINTENANCE.md#pindah-dari-versi-15-ke-bawah).
- Struktur database berasal dari folder `database/` dan tidak perlu lagi disalin ke SQL Editor. `npm run db:migrate` menyiapkan database kosong, mengadopsi database versi lama, atau menerapkan yang baru saja, semuanya dalam satu transaksi. Di Vercel, build situs yang tayang menjalankannya sendiri. Lihat [penjelasannya](./docs/ARCHITECTURE.md#8-database).
- Setup cukup satu baris, `DATABASE_URL`. Alamat penyimpanan berkas dibaca dari sana, rahasia sesi dan kunci notifikasi perangkat dibuat sendiri, dan database yang masih kosong langsung disiapkan oleh `npm run dev` maupun `npm run build`. Pengaturan lama tetap berlaku bila diisi; semuanya kini opsional dan dijelaskan di [`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md).
- Berkas contohnya kini bernama `.env.example`, disalin menjadi `.env`. Berkas `.env.local` yang sudah ada tetap dibaca.
- Logo baru, Ubin: empat ubin galeri yang menyusun huruf R. Lambangnya tampil di kapsul atas, ikon tab, ikon aplikasi, dan kartu tautan selama situs masih bernama "Ruang Bersama". Begitu diberi nama sendiri, situs tanpa logo memakai huruf depan namanya, sekarang juga sebagai ikon tab. Lihat [identitasnya](./docs/brand/README.md).
- Warna bawaan kini merah saga `#D9362A` dengan aksen `#F2725A`. Situs yang sudah memilih warna sendiri tidak berubah.
- Mode demo berisi 24 ilustrasi dan tiga video yang digambar khusus untuk template ini, termasuk potret anggota dan sampul artikel. Sebelumnya isinya gradien.
- README ditulis ulang dan tersedia dalam bahasa Inggris. Cara merawat situs pindah ke [`docs/MAINTENANCE.md`](./docs/MAINTENANCE.md), dan daftar perintah ke panduan berkontribusi.
- Situs versi lama yang belum mengisi `DATABASE_URL` menolak dibangun dan menyebut yang kurang. Sebelumnya situs yang pengaturannya kurang tayang dengan isi contoh.
- Avatar dan foto galeri kini memiliki pilihan lebar tambahan untuk layar berkepadatan tinggi. Gambar asli di penyimpanan tetap utuh.
- Enam kartu media pertama mempertahankan animasi masuk di desktop. Kartu selanjutnya langsung terlihat saat digulir. Penanda pengumuman dan acara berhenti berdenyut setelah dua kali.
- Bilah bawah memakai kaca navigasi dengan gradasi di belakang teks. Ikon aktif tetap memakai warna tema.
- Tautan menunggu fokus keyboard atau arah kursor sebelum memuat rute lain. Beranda dan galeri tidak lagi memulai transisi seluruh halaman saat konten pertama tersedia.
- Galeri, album, sorotan, koleksi tersimpan, dan pin terkait berbagi pemilihan ukuran gambar sesuai lebar kolom. Pratinjau video tanpa poster menunda pemuatan di peramban yang mendukungnya.
- Filter bentuk dan tampilan galeri sejajar jika ruang cukup. Penanda jumlah slide dan video memakai latar lebih gelap agar terbaca di atas foto terang.
- Memperbarui `next` dan `eslint-config-next` ke 16.5.1 serta `motion` ke 15.0.2.
- Memperbarui `domutils` ke 4.1.2 dan `dom-serializer` ke 3.2.0, paket pendukung pembersih HTML artikel, untuk menutup celah beban CPU pada HTML yang bersarang sangat dalam. Situs tidak memakai fungsi yang terdampak.
- Beranda layar sentuh memakai latar CSS statis dan memusatkan efek kaca pada navigasi. Dekorasi 3D desktop menunggu keberhasilan gambar latar.
- Batas unggah foto, video, dan audio kini 50 MB, sama dengan batas ukuran file penyimpanan paket gratis. File yang lebih besar ditolak sebelum diunggah dengan pesan yang jelas. Untuk batas lebih besar, naikkan `UPLOAD_LIMITS` di `src/lib/constants.ts` bersama `file_size_limit` bucket di `database/definitions/30_storage.sql`, `SHARE_MAX_FILE_BYTES` di `public/sw.js`, dan batas global penyimpanan.
- Isian Unggah sebagai kini juga berlaku untuk admin. Admin yang mengosongkannya tercatat dengan namanya sendiri.
- Pin tanpa judul atau caption mendapat judul dan deskripsi unik: urutan di album (misalnya Foto ke-3 · Nama Album), atau kategori, pengunggah, tanggal, dan jam. Halaman, kartu sosial, data terstruktur, dan sitemap memakai judul yang sama.
- `robots.txt` mengizinkan `/api/og` agar kartu pratinjau tautan dapat diambil mesin pencari dan layanan pratinjau tautan.
- Bilah bawah ponsel kini berisi Beranda, Galeri, satu tab pilihan admin, dan Profil, dengan tombol Buat di tengah. Tahan atau tarik Buat ke atas untuk membuka Pesan Anonim dan Kilas Balik.
- Kapsul atas di halaman Pin, artikel, dan profil anggota menampilkan judul asli halaman. Tombol di kapsul dirampingkan menjadi Cari dan Musik. Di desktop, pemicu pencarian tampil sebagai kolom "Cari… ⌘K" dan rel navigasinya memakai tab yang sama dengan bilah bawah.
- Panel cepat menampilkan delapan tujuan di luar bilah tab dalam susunan 4 × 2 tanpa duplikat, ditambah tombol Musik dan Tema. Tinggi panel pas dengan isinya dan memanjang saat pengunjung mengetik pencarian. Di layar sempit, label panjang turun ke baris kedua.
- Menu kalender agenda memakai item menu bersama `LiquidMenuItem`: fokus langsung ke pilihan pertama, panah atas/bawah, Home/End, dan Tab untuk menutup.
- Kode dan dokumentasi memakai istilah umum "pencarian cepat" dan "aktivitas langsung". Pemicu pencarian cepat di halaman 404 kini bernama `QuickSearchButton`.
- Tombol bisu di pemutar kini diingat antar-halaman dan kunjungan, serta berlaku untuk playlist maupun musik Pin.
- Pilihan lagu Songfess hanya menampilkan lagu playlist situs, tidak termasuk lagu khusus Pin. Pencarian anggota dan lagu berbagi satu aturan pencocokan teks (tanpa beda huruf besar dan aksen).
- Pin tidak lagi menandai anggota secara otomatis dari nama di teksnya; nama yang cocok kini hanya menjadi saran di form. Tag lama tetap tersimpan, tidak ikut terhapus saat nama anggota diubah, dan dapat dirapikan admin lewat Edit postingan. Artikel tetap mencocokkan nama anggota secara otomatis.
- Foto Pin yang sisi terpanjangnya lebih dari 2048 px kini diperkecil di perangkat sebelum diunggah, lewat jalur ekspor editor foto (WebP, rasio dan orientasi tetap). Unggahan jadi jauh lebih ringan, dan pengoptimal gambar tidak lagi kehabisan waktu saat mengambil berkas kamera berukuran beberapa MB. Foto yang sudah dalam batas, video, dan gambar animasi tidak disentuh. Editor tetap memakai berkas beresolusi penuh agar hasil crop tetap tajam. Pin yang sudah ada tidak berubah.
- Halaman Pin tampil imersif. Di ponsel foto tampil utuh dari tepi ke tepi layar (foto yang sangat tinggi mengikuti tinggi layar), dan latar halamannya mengambil cahaya dari foto itu. Saat digulir, panel detail meluncur menutupi foto yang perlahan meredup. Di laptop foto diam di kiri dengan ukuran jauh lebih besar, sedangkan detail dan Pin Lainnya mengalir di kanan. Titik dan penghitung slide diganti rel foto kecil di luar foto, dan tombol perbesar diganti dengan mengetuk fotonya. Selama foto utamanya dimuat, versi samarnya tampil lebih dulu supaya layar tidak kosong.
- Keterangan Pin menjadi satu panel. Kapsul lagu berada di baris pengunggah, dan anggota yang ditandai diringkas menjadi satu baris ("Bersama Nadia, Raka, dan 4 lainnya") yang bisa dibuka. Pin tanpa komentar cukup menampilkan satu kolom tulis; nama tampilan diatur dari tombol di dalam kolom itu.
- Kapsul atas dan kartu Berikutnya memakai sebutan Pin yang singkat, misalnya "Kegiatan dari Nadia". Judul lengkapnya tetap dipakai mesin pencari dan tautan yang dibagikan.
- Tampilan layar penuh di ponsel memakai seluruh layar. Satu ketukan menyembunyikan atau menampilkan semua tombolnya; foto yang dibuka dari halaman Pin langsung tampil tanpa tombol.
- Halaman Pin kini disimpan setelah dibuka pertama kali, tidak lagi dirender ulang di setiap kunjungan. Isinya disegarkan saat Pin, album, anggota, reaksi, atau komentarnya berubah. Menunjuk kartu Pin dengan tetikus menyiapkan halamannya lebih dulu.
- Ajakan mengaktifkan notifikasi tidak lagi melayang di halaman Pin. Beranda, Galeri, dan halaman lain tetap menampilkannya.
- Node.js minimal kini 22.18, karena skrip database membaca berkas TypeScript secara langsung.
- Isi satu halaman diambil dengan jauh lebih sedikit perjalanan ke database: kartu moderasi beserta slide, tag, dan lagunya cukup satu kueri, begitu juga galeri dengan semua hitungannya.
- Setiap aksi tersimpan utuh atau tidak sama sekali. Contohnya Pin beserta slide, tag, dan lagunya, atau blokir IP beserta penghapusan komentarnya.
- Pin kiriman admin disetujui lewat jalur yang sama dengan tombol Setujui. Bila penyimpanan berkasnya sedang bermasalah, Pin itu menunggu di antrean moderasi; sebelumnya kirimannya dibatalkan dan harus diunggah ulang.
- Urutan lagu baru dihitung server, jadi dua lagu yang ditambahkan bersamaan tidak mendapat nomor yang sama.
- Database yang tidak bisa dihubungi kini menampilkan halaman "Halaman belum bisa dimuat" dengan tombol coba lagi. Sebelumnya admin yang sedang masuk dianggap belum masuk.
- Playlist yang dimuat ulang di peramban kini lewat `/api/music`, sehingga peramban tidak lagi mengunduh klien database.
- Peramban tidak lagi memegang kunci apa pun saat mengunggah. Izin yang ditandatangani server untuk satu berkas sudah cukup.
- Berkas foto, video, dan lagu kini diurus satu modul server yang memakai kunci rahasia baru Supabase (`sb_secret_…`). Kunci `service_role` lama dihapus Supabase awal 2027.

### Diperbaiki

- Halaman tidak lagi berkedip sekali sesaat sebelum berpindah pada navigasi pertama setelah situs dibuka.
- Lagu yang sedang diputar tidak lagi membuat seluruh halaman menghitung ulang gayanya puluhan kali per detik. Efek visual yang mengikuti lagu kini hanya berjalan bila ada kartu yang memakainya.
- Alamat Pin yang tidak ada atau belum disetujui kini menjawab 404, bukan halaman kosong berstatus 200.
- Foto Pin tetap tampil saat pengoptimal gambar gagal, misalnya karena koneksi server lambat atau kuotanya habis. Halaman Pin dan tampilan layar penuh memuat berkas aslinya, dan foto kecil menjadi gradien, bukan ikon rusak.
- Navigasi dan filter hanya menggandakan isi saat lensa pembesar tampil. Pil langsung pindah ke pilihan terdekat saat pengurangan gerak aktif. Geser di tepi kategori kini menggulir wadah daftar yang sesuai.
- Pengukuran awal kontrol dan daftar horizontal mengikuti tata letak dari peramban. Kartu hitung mundur di beranda tampil tanpa kemiringan awal agar pil aktif tepat menutupi satuan waktu yang dipilih.
- Galeri menyaring [seluruh koleksi](./docs/ARCHITECTURE.md#pencarian-dan-paginasi-galeri) sebelum membagi hasil per halaman. Pencarian, kategori, jenis, dan bentuk media tetap selaras dengan URL saat kontrol diketuk berurutan atau pengunjung kembali ke halaman sebelumnya.
- Pengunjung tetap dapat membuka pin, berpindah kartu, dan menampilkan kode QR ketika WebGL2 tidak tersedia.
- Pil aktif navigasi mengikuti posisi dan lebar tab hingga pecahan piksel setelah digeser.
- Unggahan di atas 6 MB tidak lagi gagal dengan pesan koneksi terputus. Unggahan bertahap memakai alamat unggah bertanda tangan (`/storage/v1/upload/resumable/sign`), dan pesan galat membedakan file terlalu besar, penolakan penyimpanan, dan koneksi yang benar-benar terputus.
- Sitemap meng-escape URL dan teks, sehingga tanda `&` atau `<` tidak lagi merusak seluruh `/sitemap.xml`.
- Mengetik judul atau caption di Edit postingan tidak lagi membuat halamannya rusak.
- Bagian situs yang baru diunduh saat dipakai tidak lagi mengganti seluruh halaman dengan layar galat ketika unduhannya gagal, misalnya karena perangkat sekejap offline. Ini berlaku untuk panel cepat, pemutar musik, editor foto, foto layar penuh, menu tahan tombol Buat, editor artikel, galeri 3D, dan hiasan 3D. Alasannya tampil di layar, isian formulir tetap ada, dan bagiannya bisa dibuka lagi setelah tersambung.
- Panel dan pesan di kapsul atas tetap terlihat walau pustaka animasinya sempat gagal diunduh. Sebelumnya isinya transparan sampai halaman dimuat ulang.
- Perangkat yang offline saat mengirim formulir tidak lagi melihat seluruh halamannya diganti layar galat. Pesannya tampil di kapsul atas, dan foto, caption, serta isian lain tetap ada.
- Pesan koneksi terputus kini berbahasa Indonesia di semua formulir publik. Sebelumnya yang tampil pesan bawaan peramban dalam bahasa Inggris.
- Unggahan tidak lagi langsung gagal saat perangkat sekejap offline, misalnya ketika berpindah dari WiFi ke data seluler. Pengirimannya dicoba lagi otomatis selama hampir 40 detik, termasuk untuk berkas kecil yang sebelumnya hanya dicoba sekali.
- Menekan Kirim lagi setelah unggahan besar terputus kini melanjutkan dari potongan terakhir. Sebelumnya mulai lagi dari nol.
- Koneksi yang putus tepat saat Pin disimpan tidak lagi membuat berkasnya diunggah ulang atau Pin-nya tersimpan dua kali.
- Unggahan tidak lagi berhenti selamanya ketika sambungannya mati diam-diam. Setelah satu menit tanpa kemajuan, pengirimannya dicoba lagi.
- Pesan unggahan membedakan koneksi yang putus, penyimpanan yang sedang sibuk, dan kuota penyimpanan situs yang habis.
- Pengaturan situs dinormalkan setiap kali dibaca dari cache. Cache yang masih berisi data versi sebelumnya tidak lagi membuat halaman gagal dimuat setelah pembaruan.
- Setelah memilih item di menu kalender, fokus keyboard kembali ke tombol pemicu alih-alih hilang ke awal halaman.
- Peramban yang belum punya encoder WebP untuk canvas tidak lagi menyimpan hasil edit atau normalisasi foto sebagai PNG lossless berukuran besar. Sumber JPEG kini disimpan sebagai JPEG, sedangkan sumber yang bisa transparan tetap PNG.
- Kiriman Pin yang gagal disimpan server kini mengunggah ulang berkasnya saat dicoba lagi, tidak lagi terus gagal karena memakai tiket yang berkasnya sudah dibersihkan.
- Gangguan sesaat saat membaca playlist, pustaka lagu, pengumuman, acara terdekat, atau bahan Kilas Balik tidak lagi tersimpan di cache sebagai isi kosong.
- Berkat penyimpanan langsung ke PostgreSQL:
  - Gangguan database sesaat ketika mengirim atau mengedit Pin tidak lagi membuang berkas yang sudah terunggah. Kiriman yang sama bisa langsung dicoba lagi tanpa mengunggah ulang.
  - Lagu yang gagal disimpan di menu Musik karena gangguan sesaat bisa dicoba lagi. Sebelumnya berkasnya sudah dihapus server, jadi percobaan berikutnya selalu gagal sampai berkasnya dipilih ulang.
  - Tag anggota atau musik Pin yang gagal disimpan kini membatalkan penyimpanannya dan memberi tahu pengguna. Sebelumnya Pin tetap tersimpan tanpa tag atau musiknya, dan hanya tercatat di log.
  - Dua admin yang menyetujui, menolak, mengedit, atau menghapus Pin yang sama bersamaan tidak lagi bisa meninggalkan berkasnya di tempat yang salah.
  - Album, artikel, dan anggota berjudul sama yang disimpan bersamaan mendapat alamat berbeda, tidak lagi gagal karena alamatnya sudah dipakai.
  - Mendaftarkan perangkat notifikasi keenam tidak lagi bisa melepas perangkat yang baru saja didaftarkan.
  - Gangguan sesaat di penyimpanan berkas dicoba lagi otomatis, dan permintaan yang tidak dijawab dibatasi waktunya. Sebelumnya tombol Setujui bisa menunggu tanpa akhir.
  - Pin yang sudah tersimpan tetapi jawabannya hilang di jalan tidak lagi tersimpan dua kali saat dikirim ulang.
  - Kiriman yang berkasnya tidak pernah sampai kini meminta unggah ulang. Sebelumnya dijawab "coba lagi" terus-menerus sampai izinnya kedaluwarsa.
- Nomor urut Pin tidak lagi berhenti di Pin ke-120 sebuah album, kategori galeri mencakup semua Pin (bukan 200 yang terbaru), dan daftar panjang tidak terpotong di 1.000 baris.
- Kategori dan tab yang sedang dipilih selalu terlihat di relnya. Sebelumnya, membuka tautan kategori Galeri atau tab Pengaturan di ponsel bisa menyembunyikan pilihannya di luar layar.
- Tombol lihat sandi berada di ujung kolomnya, juga di formulir akun admin.
- Ikon layar utama kini gambar PNG bila pemiliknya belum mengunggah ikon. Ikon SVG sebelumnya diabaikan sebagian ponsel.
- Pilihan Semua, Pengurus, dan Anggota di ponsel tidak lagi berdempetan.
- Tab Pengaturan yang menempel saat digulir tidak lagi bertumpuk dengan tulisan di belakangnya.
- Tautan pengumuman dan acara yang akan ditolak database, misalnya HTTPS dengan nomor port, kini dijelaskan di formulirnya. Sebelumnya hanya muncul pesan gagal menyimpan. Path yang diam-diam mengarah ke situs lain, seperti `/a/..//situs-lain`, juga ditolak.

### Ditambahkan

- Geser antar-Pin. Setelah foto terakhir, geseran berikutnya langsung masuk ke Pin lain; geser balik kembali ke foto terakhir Pin sebelumnya. Urutannya Pin dalam album yang sama, lalu Pin terbaru. Alamat, lagu, dan komentar mengikuti Pin yang terlihat, dan tombol Kembali langsung ke halaman asal. Di laptop tersedia tombol panah, panah keyboard ← →, dan seretan tetikus. Kartu Berikutnya selalu terlihat walau fotonya banyak.
- "Unduh foto ini" di menu ⋯ halaman Pin menyimpan berkas asli foto atau video yang sedang dilihat.
- Mode grafis ringan otomatis untuk penghemat data, keterbatasan grafis, dan gulir yang tersendat berulang. Pengunjung juga dapat menonaktifkan Tampilan Spasial di Profil.
- Kartu sosial Pin di `/api/og/pin/[id]`. Kartu ini menjadi gambar pratinjau Pin video serta thumbnail data terstruktur `VideoObject`.
- Sitemap memuat entri video untuk Pin video. `<lastmod>` Pin memakai kolom baru `media.updated_at` yang hanya berubah saat isi Pin berubah, bukan saat Pin disematkan.
- Admin dapat memilih tab ke-4 bilah navigasi (Blog, Agenda, Album, atau Anggota) di **Pengaturan → Identitas**. Bawaannya tetap Blog.
- Menu ⋯ di kapsul atas halaman Pin, artikel, dan profil anggota berisi Bagikan tautan dan Kartu Story 9:16. Halaman dengan satu aksi tetap menampilkan tombol biasa.
- Sakelar Mode gelap di Preferensi Profil, melengkapi tombol tema di panel cepat.
- Ubin Notifikasi di panel cepat dengan titik penanda saat ada pengumuman baru.
- Tandai anggota saat membuat Pin. Baris "Tandai anggota" di bawah Caption menampilkan anggota terpilih sebagai chip dan membuka sheet kaca berisi pencarian serta grid avatar (maksimal 20 anggota). Nama yang disebut di judul atau caption muncul sebagai saran sekali ketuk. Tag tampil di bagian "Anggota terkait" halaman Pin, riwayat profil anggota, dan Kilas Balik. Tag kiriman pengunjung baru tampil setelah Pin disetujui; admin melihatnya di kartu moderasi dan dapat mengubahnya di Edit postingan.
- Musik Pin. Baris "Musik" di bawah Tandai anggota membuka sheet kaca untuk mencari lagu di pustaka, mendengarkan pratinjau, memilih satu lagu, dan menggeser titik mulainya. Musik menyala otomatis saat halaman Pin dibuka, berulang dari titik mulainya, dan berhenti saat pengunjung pindah halaman; pindah ke Pin sebelumnya/berikutnya langsung mengganti lagu. Playlist latar dijeda selama itu dan dilanjutkan dari posisi semula hanya bila tadinya sedang diputar. Kapsul "♪ Judul — Artis" menjadi tombol jeda/suara. Bila peramban belum mengizinkan suara (pengunjung datang langsung dari tautan), kapsul menampilkan "Ketuk untuk suara" dan lagu mulai pada sentuhan pertama. Mode hemat data dan suara yang dibisukan tidak memutar otomatis. Video di Pin bermusik mulai tanpa suara, dan lagu dijeda saat suara video dinyalakan. Admin dapat mendengar lagu di kartu moderasi serta mengganti atau melepasnya di Edit postingan.
- Unggah lagu sendiri saat membuat Pin. Sheet musik kini punya tab "Unggah": pilih satu lagu dari perangkat (maksimal 10 MB), dengarkan, beri judul dan artis, lalu geser titik mulainya. Berkas baru dikirim saat Pin dibagikan. Lagu kiriman disimpan di bucket privat `music-inbox` dan ditinjau bersama Pin-nya. Bila Pin disetujui, lagu masuk pustaka sebagai "Khusus Pin". Bila Pin ditolak, lagu tetap privat dan terhapus bersama Pin. Berkas yang sudah ada di pustaka langsung dipakai tanpa diunggah ulang, juga di menu Musik admin. Pengunjung dapat mengunggah lima lagu per jam.
- Pustaka musik. Lagu yang diunggah admin di menu Musik bisa dipakai ulang oleh Pin mana pun. Sakelar baru "Keluarkan dari playlist situs" menjadikan lagu "Khusus Pin": tetap bisa dipilih untuk Pin tanpa ikut diputar sebagai musik latar. Lagu lama tetap di playlist. Menghapus lagu hanya melepas musik dari Pin yang memakainya.
- Cadangan database. `npm run db:backup` menyimpan seluruh tabel ke folder `cadangan/`, dan `-- --photos` menambahkan foto, video, serta lagunya, termasuk kiriman yang belum disetujui. Unduhan yang terputus dilanjutkan dari titik terakhirnya. `npm run db:restore` memulihkannya setelah memeriksa setiap baris. Lihat [cara mencadangkan](./docs/MAINTENANCE.md#mencadangkan-database).
- Dua akun database dengan hak terbatas, dibuat otomatis. Akun halaman publik hanya bisa membaca kolom publik dari isi yang sudah terbit; akun server mengubah isi, tetapi tidak strukturnya. Sandi keduanya mengikuti sandi database. Setelah sandi itu diganti, jalankan `npm run db:migrate -- --apply --new-password`; di Vercel, deploy ulang sudah cukup.
- Tab **Unggahan** di Pengaturan untuk memasang kunci Supabase Storage. Kuncinya diperiksa dulu ke Supabase, langsung berlaku tanpa menyalakan ulang situs, dan tidak pernah ditampilkan lagi. Dasbor menunjukkan langkah ini kepada Owner sampai selesai, dan formulir unggah menjelaskan alasannya selama kuncinya belum terpasang.
- `npm run db:migrate -- --apply --new-secret` mengganti rahasia sesi, sehingga semua orang keluar.
- Halaman rilis GitHub dibuat otomatis dari catatan ini setiap kali tag versi didorong.
- Formulir issue untuk pertanyaan, memperkenalkan situs, dan sponsor atau mitra, serta halaman [bantuan](./.github/SUPPORT.md).
- Tombol deploy ke Vercel di README. Alamat database yang dipasang integrasi Supabase (`POSTGRES_URL`) dikenali, jadi tidak ada yang perlu diisi.

### Dihapus

- Tombol Media asli serta kartu Sebelumnya/Berikutnya khusus album di halaman Pin, diganti "Unduh foto ini" dan geser antar-Pin.
- Kode yang tidak lagi dipakai: komponen `Emblem3D` beserta `LazyEmblem3D`, hook `useMotionPresence`, konstanta `SPRING_SMOOTH` dan `SPRING_BOUNCY`, fungsi `clearDeviceCookie`, `isTrustedDeviceFor`, dan `takeSharedFiles`, serta ekspor ulang `ADMIN_LEGACY_PATHS` dari `src/lib/constants.ts`.
- Fitur Simpan beserta seluruh kodenya: tombol Simpan dan ketuk dua kali untuk menyimpan di carousel, halaman `/tersimpan`, API `/api/tersimpan`, hook `useSavedItems` (termasuk impor/ekspor JSON), fungsi baca `getMediaByIds` dan `getPublishedPostsByIds`, batas `SAVED_ITEM_LIMITS`, serta komponen `PinMedia`. `share-save.tsx` menjadi `share-button.tsx` dan hanya berisi tombol Bagikan.
- Seluruh jalur Data API beserta paket `@supabase/supabase-js` dan `@supabase/ssr`. `supabase/schema.sql` pindah menjadi `database/legacy-schema.sql`, dan hanya dipakai sekali saat mengadopsi database versi lama.
- Perintah `npm run check:schema` dan `npm run check:member-slugs`. Isinya kini diuji langsung di PostgreSQL lewat `npm run test:unit`.
- Orb aksi cepat di pojok desktop. Tombol Buat kini ada di rel navigasi kapsul atas, dan pintasan lainnya di panel cepat.

## [1.5.0] - 2026-12-07

### Ditambahkan

- **Primitif Liquid Glass Terpusat (`src/components/ui/` & `src/components/motion/`)**:
  - **`LiquidSlider` (`src/components/ui/liquid-slider.tsx`)**: slider kaca cair dengan jalur cekung, pengisi *gloss*, knop tetesan elastis, pil nilai mengambang (*loupe*), reset klik ganda, dan dukungan keyboard ARIA penuh (menggantikan seluruh `<input type="range">` native pada `PhotoEditor` dan pemutar musik Dynamic Island).
  - **`LiquidPopover` & `LiquidSelect` (`src/components/ui/liquid-popover.tsx`, `liquid-select.tsx`)**: menu kaca cair berbasis portal `.sheet-panel` dengan *viewport flip* otomatis, pegas `SPRING_SHEET`, dan pelacak *dirty form* (menggantikan seluruh `<select>` native di Panel Admin serta popover `AddToCalendar` dan pemilih lagu Songfess).
  - **`LiquidBanner` (`src/components/ui/liquid-banner.tsx`)**: banner status/galat kaca cair semantik (`info`, `success`, `warning`, `danger`) untuk form Auth, Notifikasi, Buat Pin, Dialog Admin, Dasbor, dan filter aktivitas.
  - **`useLiquidChartScrub` (`src/components/motion/use-liquid-chart-scrub.ts`)**: hook sapuan jari/kursor 1D & 2D untuk kapsul titik `MediaCarousel`, grafik 12 bulan `WrappedShowcase`, dan heatmap 26×7 `MemberHeatmap`.
- **Cakupan Uji Baru**: unit test `computeSliderValue`, `resolveClosestCellIndex`, dan `isDepthTargetHydrated` (30/30 lulus) serta E2E gestur `Switch` scrub, grafik 12 bulan Kilas Balik, dek Story 4 arah, dan uji regresi anti-hydration-mismatch saat kursor bergerak di atas Hero (27/27 lulus).

### Diubah

- **Penyatuan 100% Scrubber & Gestur Geser/Cubit di Seluruh Situs**:
  - Seluruh 9 scrubber (`Segmented`, `MediaGridControls`, `FilterChips`, `AdminTabs`, `Pagination`, Spotlight filter, pemilih tahun Kilas Balik, sakelar tampilan aktivitas anggota, dan 6 tab diagram Anatomy) kini berjalan di atas satu komponen `LiquidPillScrubber` tanpa duplikasi logika.
  - `Switch` kini mendukung **geser jari kontinu (`0..20px`)** dengan tetesan kaca memanjang; `WrappedStoryDeck` mendukung gestur jeli 4 arah (geser kiri/kanan berpindah bab, tarik ke bawah untuk menutup, serta ketuk tepi); Dynamic Island Quick Panel, pemutar musik, dan `NotifPrompt` mendukung usap jeli untuk menutup.
- **Pondasi Optik, Penyelarasan Tata Letak & Footer Monolith**:
  - Pembatasan kilau Fresnel `::after` pada semua permukaan kaca, pelepasan `backdrop-filter` bersarang di `.liquid-pill-track` agar tetesan aktif bebas terpotong, token jarak chrome tunggal (`--island-bottom`, `--tabbar-clearance`), penyelarasan lebar Dynamic Island desktop dengan kolom utama (`1104px`), Bento `/profil` simetris 2 kolom mobile & 3 kolom desktop tanpa ruang kosong, floating dock `Bagikan Pin` di `/buat`, serta perombakan `SiteColophon` menjadi kartu monolith Liquid Glass dua kolom simetris dengan tombol `Ke atas ↑`.
- **Konsistensi 100% Panel Admin, Editor Foto & Editor Blog**:
  - Pemutakhiran krom gelap buram `PhotoEditor`, penyatuan `StatusBadge` ke `Chip` Liquid Glass, `ConfirmSheet` & tombol aksi berbingkai kaca, kartu moderasi media, toolbar spekular `RichEditor`, serta pembersihan duplikat `ThemeToggle` di `AdminShell` dan latar buram solid di halaman sistem (`offline`, `not-found`, `error`).

### Diperbaiki

- **Gerbang Hidrasi Terpusat (`MotionContext`, `MotionPage`, `useDepthPointer`, `LiquidPopover`)**:
  - Menahan mutasi DOM imperatif (`data-liquid-lit`, `data-depth-active`, `--lg-x/--lg-y`) sampai dokumen dan segmen `.route-motion` selesai terhidrasi sehingga pergerakan kursor di atas Hero saat halaman dimuat tidak lagi memicu React hydration mismatch.
  - Mengganti pemeriksaan `typeof document` pada `LiquidPopover` dengan `useHydrated()` untuk menjamin kecocokan render SSR dan klien.

## [1.4.1] - 2026-12-07

### Ditambahkan

- **Primitif `LiquidPillScrubber` Terpusat (`src/components/ui/liquid-pill-scrubber.tsx`) & `CategoryField` (`src/components/admin/form-controls.tsx`)**:
  - Komponen pemilih pil Liquid Glass tunggal berbasis `useLiquidScrub` (tetesan *pop-out*, lensa pembesar `loupeClipPath`, cubitan elastis 2D saat digeser, `touch-pan-y`, auto-scroll halus di tepi, dan navigasi keyboard penuh) yang dipakai ulang di seluruh situs.
- **Cakupan Uji Baru**: uji unit untuk memastikan seluruh 5 preset tema memakai token Liquid Glass jernih (`--glass-bg`, `--glass-card-bg`, `--glass-card-border`) di mode Terang & Gelap, serta uji E2E gestur geser `Kategori` pada `/buat`.

### Diubah

- **100% Seluruh 5 Preset Tema Di-upgrade ke Liquid Glass (`src/lib/theme/presets.ts`, `src/lib/theme/engine.ts`)**:
  - Menghapus seluruh nilai lama berkabut/kaca susu (`glassBg: 0.72–0.84`) dan border gelap datar pada preset non-bawaan (`Editorial Glass`, `Midnight Botanical`, `Studio Neo-Bento`, `Tactile Glass`); seluruh preset kini memancarkan `--glass-bg`, `--glass-bg-strong`, `--glass-card-bg`, `--glass-card-border`, dan `--glass-border` kaca bening jernih yang konsisten di Terang & Gelap, termasuk pratinjau langsung di Pengaturan Identitas Admin.
- **Konsistensi 100% Gestur Geser & Cubit di Seluruh Situs**:
  - Menyatukan seluruh pemilih yang sebelumnya statis ke fisika geser & cubit Liquid Glass: `Kategori` & composer `/buat`, tab `AdminTabs`, `FilterChips` (`/galeri`, `/blog`), `MediaGridControls`, `WrappedShowcase` (`/kilas-balik`), `EcosystemLive` (Anatomi), `MemberBrowser` (`/anggota`), `PinComments` (`/pin/[id]`), `MessageFeedBrowser` (`/pesan`), `SavedBrowser` (`/tersimpan`), `PhotoEditor`, `CategoryField` Editor Media & Blog Admin, pemilih gaya sorotan `RichEditor`, serta pratinjau `Desktop | Ponsel` di Pengaturan Beranda.
  - Memperbaiki konflik `touch-action: manipulation` pada perangkat sentuh asli dengan `touch-none` / `touch-pan-y` eksplisit pada tiap anak kontrol agar geser & cubit iPhone/Android berjalan mulus tanpa dibajak guliran browser.
- **Penyempurnaan Hero & Tombol `+` Kaca Bening**:
  - Menghilangkan kotak bawah Hero yang keruh dan tombol merah mencolok pada Hero berfoto maupun orb `+` kanan bawah; tombol `+` Tab Bar dan `+ Buat` desktop kini memakai material Liquid Glass bening yang menyatu 1:1 dengan kapsul navigasi.
  - Memperhalus tombol `Bagikan Pin` non-aktif di `/buat` memakai pil kaca frosted (`variant="glass"`) serta `scroll-mb-28` agar `Kategori` & `Izinkan komentar` selalu tampil bersih di atas tombol bawah.

### Diperbaiki

- **Optimasi Scroll & GPU Ponsel/Laptop**:
  - Menonaktifkan `backdrop-filter: url(#...)` SVG refraktif dan WebGL2 pada perangkat sentuh kasar (`(hover: none) and (pointer: coarse)`), meringkas pipeline filter SVG desktop dari 11 menjadi 4 tahap, menghapus `backdrop-filter` berlebih dari kartu/chip/input yang ikut digulir, dan membatasi efek 3D `scrollDepth` Hero khusus desktop `pointer: fine`.
  - Mengoptimalkan `LiquidGlassLens` WebGL2 dengan `failIfMajorPerformanceCaveat: true`, DPR cap `1.0`, dan **0% penggunaan GPU saat kursor diam** (loop rAF berhenti otomatis setelah pegas kembali diam dan hanya aktif saat pointer berinteraksi).

## [1.4.0] - 2026-12-06

### Ditambahkan

- **Mesin Optik Liquid Glass Murni (`src/lib/liquid-glass/optics.ts`, `src/components/ui/liquid-glass-surface.tsx`, `src/components/ui/liquid-glass-defs.tsx`)**:
  - Perhitungan kurva `convex_squircle`, pembiasan **Hukum Snell** (`n = 1.5`), dispersi kromatik RGB tepi, serta tabel Fresnel 128-entri dalam buffer `Uint32Array` sekali lintasan dengan cache LRU (`0ms/frame`) dan filter SVG per-elemen berbasis `ResizeObserver` pada Chromium, lengkap dengan fallback kaca bening elegan pada Safari dan Firefox.
  - Kilau spekular Fresnel universal (`--lg-x`, `--lg-y`, `[data-liquid-lit]`) melalui satu listener pointer pasif (`useDepthPointer`) untuk kursor desktop maupun sentuhan jari ponsel.
  - Dukungan `@supports (corner-shape: squircle)` untuk sudut kontinu iOS pada kartu, modal, dan wadah kaca, serta lensa GPU WebGL2 (`LiquidGlassLens`) interaktif *hover-only* pada Hero foto (0% halangan wajah saat diam).
- **Fisika Jeli Liquid Glass Apple iOS 26 Presisi (`src/components/motion/use-liquid-jelly.ts`, `use-liquid-scrub.ts`, `springs.ts`)**:
  - Hook terpusat `useLiquidJelly` dan fungsi murni `computeVolumePreservingPinch` penjaga volume (`scaleX × scaleY ≈ 1`) dengan pegas iOS 26 Presisi (`SPRING_LIQUID_JELLY`, `SPRING_LIQUID_TRAVEL`, `SPRING_LIQUID_LIFT`).
  - **Pop-Out Magnifying Droplet & Cross-Browser Clipped Loupe (`loupeClipPath` 120Hz)**: tetesan kaca mengembang keluar batas kapsul baik saat digeser maupun saat *tap* berpindah menu, membesarkan ikon dan teks di baliknya secara optik lintas Chrome, Safari iOS, dan Firefox.
  - Diterapkan konsisten pada **Split Capsule Tab Bar** (termasuk cubit vertikal ke atas dan Orb `+` kenyal segala arah), **Dynamic Island** (tarik tetesan air mata ke bawah/atas), **Desktop Top Bar** (geser horizontal melintasi menu), **`Segmented`**, sakelar kepadatan Galeri (`MediaGridControls`), sakelar tampilan Profil (`MemberActivityExplorer`), **`Switch` iOS 26** (knop mengembang menjadi gelembung kaca transparan), serta tarikan atas **`Modal`** sheet.
- **Primitif `HorizontalRail`** (`src/components/ui/horizontal-rail.tsx`) dengan *scroll-snap*, tepi pudar adaptif, dan panah kaca desktop yang sadar ujung guliran (dipakai bersama oleh `MemberRail`, `MemoriesRail`, dan `MessageBoard`), serta komponen **`HeroGlassActions` / `HeroPhotoGlassDeck`** (`src/components/public/hero-glass-dock.tsx`).
- **Pengujian Otomatis Penuh (`Vitest` & `Playwright`)**: unit test keamanan, autentikasi, OKLCH/APCA, QR offline, Songfess, slug, waktu deterministik, optik Hukum Snell, dan fisika cubit jeli (`tests/unit/`), serta E2E seluruh rute publik, gestur Liquid Glass, validasi bebas CSS Backdrop Root, dan audit aksesibilitas **WCAG 2.2 AA Mode Terang & Gelap** (`tests/e2e/public-smoke.spec.ts`).

### Diubah

- **Konsistensi 100% Material Liquid Glass Publik & Panel Admin**: seluruh permukaan kartu (`.glass-card`), cekungan (`.glass-well`), pil sekunder (`.glass-pill-subtle`), Bento Beranda, kolofon arsitektural (`SiteColophon`), katalog Blog 2 kolom editorial, bingkai optik 1px Galeri dengan pratinjau hover desktop, serta seluruh dasbor & form Panel Admin (termasuk *Readiness Checklist* auto-sembunyi dan pratinjau tema Liquid Glass langsung) disatukan di atas token kaca adaptif Terang/Gelap.
- **Navigasi Bebas CSS Backdrop Root**: penghapusan `view-transition-name` pada pembungkus Dynamic Island dan Tab Bar agar `backdrop-filter` refraktif selalu aktif penuh di desktop maupun mobile, plus *micro-squish* penjaga volume seragam pada seluruh tombol dan pil kaca.
- **Keamanan & Stabilitas Runtime**: penguatan keamanan unggahan, pemformatan tanggal/zona waktu deterministik bebas hydration drift (`zonedParts()`), pengamanan `ViewTransition` saat tab berada di latar belakang (`Document hidden`), serta optimasi `content-visibility: auto` (`.cv-auto`) dan *code-splitting*.

## [1.3.0] - 2026-11-20

### Ditambahkan

- **Generator QR Matrix Offline** murni TypeScript bebas dependensi di `src/lib/qr/index.ts`
  dan komponen vektor `QrCodeSvg` di `src/components/ui/qr-code.tsx` (ISO/IEC 18004,
  Byte-mode, koreksi galat level M, versi 1–10) sehingga bekerja 100% offline pada PWA.
- **Kartu Anggota Digital Holografik 3D (`MemberPassModal`)** di
  `src/components/public/profil/member-pass-modal.tsx`: kartu ID dua sisi (flip 3D) dengan
  kilau foil holografik berbasis `--depth-px/--depth-py`, kode QR profil offline di sisi
  belakang, salin tautan cepat, dan ekspor **Kartu Story `9:16`** lengkap dengan foto profil
  nyata & lencana QR.
- **Siaran Pengumuman *Live Activity* di Dynamic Island**
  (`src/components/public/dynamic-island/views/announcement-activity.tsx`): notifikasi terbaru
  (≤ 72 jam) yang belum dibaca tampil otomatis sebagai chip *Live Activity* dan kartu panel
  cepat dengan tombol *"Tandai dibaca"* yang sinkron lintas tab dengan `/notifikasi`
  (`STORAGE_KEYS.notificationLastSeen`).
- **Halaman Kilas Balik Komunitas (`/kilas-balik`)** (`src/lib/wrapped/index.ts`,
  `src/components/public/wrapped-showcase.tsx`, `src/app/kilas-balik/page.tsx`): rangkuman
  perjalanan komunitas tanpa tabel baru dengan filter periode tahun, ubin statistik
  beranimasi, grafik ritme 12 bulan murni CSS, topik teraktif, album terpadat, anggota paling
  sering terekam, pesan terpopuler, tombol putar **Songfess terfavorit** langsung ke Dynamic
  Island, dan ekspor **Kartu Story `9:16` (`kind: "wrapped"`)**.
- **Reaksi Emoji Cepat untuk Pin Galeri & Artikel Blog (`public.content_reactions`)**:
  - Skema tabel idempoten + RLS tertutup (`visitor_id` tidak pernah terbuka ke `anon`) +
    dua RPC atomik `SECURITY DEFINER` (`get_reaction_counts` & `toggle_content_reaction`) di
    `supabase/schema.sql`, lengkap dengan uji otomatis PGlite di `scripts/check-schema.mjs`.
  - Endpoint terproteksi `POST /api/reactions` (`guardPublicMutation`, `RATE_LIMITS.reaction`,
    cookie pengunjung HMAC) serta komponen terpusat `ReactionBar` di `/pin/[id]` dan
    `/blog/[slug]` dengan degradasi anggun pra-migrasi dan mode demo interaktif.
- Primitif bersama **`CopyButton`** (`src/components/ui/copy-button.tsx`) dan toolbar grid
  media **`MediaGridControls`** (`src/components/public/media-grid-controls.tsx`) yang dipakai
  ulang lintas Galeri, Detail Album, Tersimpan, Tentang, Profil Anggota, dan Pengaturan Admin.
- Varian baru **`kind: "pin"`** dan **`kind: "wrapped"`** beserta foto profil & QR Code pada
  mesin **Kartu Story `9:16`** (`src/lib/story-card/index.ts`).

### Diubah

- **Profil Anggota Interaktif (`/profil/[slug]`)**: `MemberActivityExplorer` menyambungkan
  klik sel pada `MemberHeatmap` (lengkap dengan label bulan/hari, hari aktif, dan rentetan
  beruntun) langsung ke `MemberTimeline` dengan filter `Semua / Media / Artikel`, pengelompokan
  bulanan, mode tampilan `Grid`, zoom foto profil via `MediaLightbox`, dan `CopyButton` pada
  nomor identitas.
- **Detail Pin & Komentar (`/pin/[id]`)**: aktivasi nama tampilan opsional pada komentar
  (`author_name` tersimpan lokal), tombol balas `@Nama`, urutan `Terbaru / Terlama`,
  penghitung karakter mendekati batas 500, respons `{ ok: true, comment }` dari `/api/comments`,
  tombol **Kartu Story `9:16`**, navigasi Sebelumnya/Berikutnya dalam album, tautan media asli,
  dan `ReactionBar`.
- **Album & Koleksi Tersimpan (`/album`, `/album/[slug]`, `/tersimpan`)**: pencarian & sortir
  album (`AlbumBrowser`), tombol **Slideshow** (`MediaLightbox`) + `MediaGridControls` +
  `ShareButton` + `EventStatusBadge` pada detail album, serta **Tersimpan Pro** (cari, tab
  Pin/Artikel, sortir tanggal simpan, tombol coba lagi, slideshow pin, ekspor cadangan JSON,
  dan kosongkan dengan konfirmasi `Modal`).
- **Beranda, Tentang, Notifikasi & Pesan Anonim**:
  - Beranda (`/`) kini menampilkan seksi **Artikel terbaru**, tautan album pada kartu Agenda
    unggulan, serta kartu pintu cepat **Kilas Balik**.
  - Halaman Tentang (`/tentang`) menghadirkan strip statistik komunitas, kontak klik-aktif
    (`mailto:`, `tel:`, tautan Google Maps), `CopyButton`, `ShareButton`, dan handle sosial
    ringkas.
  - Halaman Notifikasi (`/notifikasi`) beralih ke `<MotionLink>` untuk tautan internal (tanpa
    memutus transisi halaman & musik), pengelompokan waktu (`Hari ini / Minggu ini / Sebelumnya`),
    filter `Semua / Baru`, kartu status Web Push perangkat, dan dukungan `DEMO_NOTIFICATIONS`.
  - `NotifPrompt` otomatis sembunyi di Mode Demo maupun saat izin browser sudah diputuskan,
    serta menunda pengingat 7 hari saat ditutup.
  - `MessageLike` menyelaraskan jumlah suka terhadap pembaruan prop terbaru dengan mikro-animasi
    burst hati.
- **Panel Admin (`/profil`, `/profil/pengunjung`, `/profil/setting`)**:
  - Dasbor Admin mendukung triase cepat pesan terbaru langsung di tempat (*Tandai dibaca*,
    *Pin/Lepas pin*, *Baca semua*) serta kartu status kanal **Web Push VAPID**.
  - Halaman Pengunjung menghadirkan **Quick Link Picker** dari artikel/agenda/album terbaru,
    pratinjau notifikasi responsif di ponsel, dialog konfirmasi `ConfirmSheet` sebelum siaran
    massal Web Push, tombol *"Gunakan ulang"* riwayat notifikasi, serta tab filter `AdminTabs`
    (`Semua / Lonceng aktif / Diblokir`).
  - Tab Pengaturan Beranda dilengkapi sakelar pratinjau Hero **Desktop / Ponsel** serta
    *builder* daftar Misi interaktif; `SeoHealth` dan `ContactSection` memakai ulang `CopyButton`.

## [1.2.0] - 2026-11-20

### Ditambahkan

- Mesin warna perseptual **OKLCH** + evaluasi kontras ganda **WCAG 2.2 AA & APCA (`Lc`)**
  di `src/lib/utils/color.ts` dan `src/lib/theme.ts`, lengkap dengan token wide-gamut
  Display P3 (`--primary-oklch`, `--accent-oklch`).
- **5 preset atmosfer tema** siap pilih dari **Admin → Pengaturan → Identitas**
  (`Liquid Spatial`, `Editorial Paper`, `Midnight Botanical` OLED, `Studio Neo-Bento`,
  dan `Tactile Zine`) dengan kartu pratinjau dual-mode (terang & gelap berdampingan).
- Utilitas CSS `@utility concentric` (sudut konsentris iOS 26 HIG) di `src/app/globals.css`,
  serta kerangka hitung mundur awal (`--`) pada `EventCountdown` sebelum hidrasi klien.
- Parser `User-Agent` + `Sec-CH-UA` Client Hints internal bebas dependensi di
  `src/lib/utils/user-agent.ts`.
- Pusat morph elemen bersama `SharedMorph` berbasis React 19.3 `<ViewTransition>`
  di `src/components/motion/shared-morph.tsx` untuk transisi mulus pada kartu Pin
  (`pin-*`), avatar Anggota (`member-*`), dan sampul Blog (`post-cover-*`), dengan
  penjangkaran persisten pada Dynamic Island (`chrome-island`) dan Tab Bar (`chrome-tabbar`).
- Komponen **Theater `MediaLightbox`** layar penuh di `src/components/ui/media-lightbox.tsx`
  dengan pendaran warna ambient dinamis, pinch-to-zoom, ketuk dua kali `2.4×`, zoom
  roda mouse/trackpad, geser terbatas saat diperbesar, dan usap ke bawah untuk menutup.
- Pengayaan artikel blog di `src/components/public/article-content.tsx` (`ArticleCover`
  & `ArticleContent`): klik foto sampul maupun ilustrasi di dalam isi artikel membuka
  Theater Lightbox, serta tombol satu klik **"Salin"** pada setiap blok kode `<pre>`.
- Hook aksesibilitas dialog terpusat `useDialogFocusTrap` di
  `src/lib/hooks/use-dialog-focus-trap.ts` (dipakai bersama oleh `Modal` dan
  `MediaLightbox`), serta gestur fisika *rubber-band drag-to-dismiss* dan grabber
  sentuh pada `src/components/ui/modal.tsx`.
- Navigasi keyboard penuh (`ArrowUp`/`ArrowDown`/`Enter`), lencana pintasan `⌘K`,
  dan filter kategori instan pada Spotlight Dynamic Island (`expanded-route-view.tsx`),
  serta daftar antrean lagu (*queue drawer*) elastis dan sampul PWA pada `MediaSession`
  pemutar musik (`music-island-view.tsx`, `music-provider.tsx`).
- Pengalaman baca editorial Blog: bilah progres baca 120fps bebas JS (`ReadingProgressBar`),
  **Daftar Isi otomatis (`ArticleToc`)** dengan pelacak subjudul aktif (`src/lib/blog/toc.ts`),
  serta ekstensi blok sorotan editorial **`Callout`** (`Catatan`, `Tips`, `Penting`,
  `Perhatian`) pada editor TipTap v3 (`rich-editor.tsx` & `src/lib/blog/callout-extension.ts`).
- Peningkatan kartu **Agenda** bergaya Luma (`event-card.tsx`): lencana status waktu nyata
  (`EventStatusBadge`), tautan lokasi interaktif ke Google Maps, ekspor **Outlook Web**
  (`calendar.ts`), dan tombol bagikan tautan spesifik acara.
- Peningkatan **Galeri Pro** (`galeri-browser.tsx` & `masonry.tsx`): filter bentuk visual
  (`Potret`, `Lanskap`, `Multi-Slide`) dan sakelar kepadatan tampilan (**Nyaman** vs **Padat**).
- Generator **Kartu Story `9:16` (`1080×1920` PNG)** terpusat di `src/lib/story-card/index.ts`
  dan `src/components/public/story-share-button.tsx` (mendukung *Web Share API* langsung ke
  Instagram/WhatsApp Story di ponsel dan unduhan PNG di desktop), terhubung ke Pesan Anonim,
  Buku Angkatan, dan Profil Anggota.
- Fitur **Songfess pada Pesan Anonim** (`src/lib/messages/songfess.ts`, `message-composer.tsx`,
  `message-card.tsx`, `/api/pesan`, dan panel moderasi admin): pengirim dapat menyematkan lagu
  aktif dari playlist situs yang dapat diputar langsung ke **Dynamic Island** saat pesan dibaca.
- **Mode Buku Angkatan (*Yearbook View*)** pada halaman Anggota (`member-browser.tsx`):
  sakelar tampilan antara grid **Direktori** dan kartu editorial **Buku Angkatan** lengkap
  dengan kutipan bio anggota dan tombol pembuatan Kartu Story `9:16`.

### Diubah

- Migrasi konfigurasi `next.config.mjs` ke `next.config.ts` bertipe penuh dengan
  pengaktifan **React Compiler** (`reactCompiler: true` + native Rust compiler
  `turbopackRustReactCompiler: true`) dan **Typed Routes** (`typedRoutes: true`).
- Pembaruan seluruh dependensi ke rilis stabil terbaru (`next` `16.4.6`, `react`
  `19.3.1`, `@tiptap/*` `3.34.0`, `tailwindcss` `4.3.5`, `lucide-react` `1.74.0`,
  `@supabase/supabase-js` `2.119.0`, `jose` `6.2.17`, `heic-to` `1.6.7`,
  `sanitize-html` `2.18.2`, dan `@electric-sql/pglite` `0.5.16`).
- `SectionHeader` memisahkan judul dan lencana jumlah item secara semantik untuk
  pembaca layar dan mesin pencari.

### Dihapus

- Dependensi `ua-parser-js` (`AGPL-3.0-or-later`) agar pohon dependensi tetap
  selaras penuh dengan lisensi MIT proyek.

## [1.1.1] - 2026-11-17

### Ditambahkan

- Dokumentasi arsitektur teknis lengkap di [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).
- Berkas komunitas open source di `.github/` (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, `PULL_REQUEST_TEMPLATE.md`, `ISSUE_TEMPLATE/`, `dependabot.yml`,
  dan `CODEOWNERS`) serta `CHANGELOG.md`.
- Konstanta `MEMBER_OG_CARD_PATH` di `src/lib/seo/index.ts` agar kartu OG profil
  anggota otomatis mewarisi dimensi metadata `1200×630`.
- Metadata `repository`, `homepage`, `bugs`, dan `keywords` di `package.json`.
- Token cookie pengunjung bertanda tangan HMAC (`signVisitorToken` / `verifyVisitorToken`),
  validator terpusat dokumen ProseMirror (`src/lib/blog/doc.ts`), serta 5 indeks
  GIN full-text search dan constraint validasi URL/endpoint pada `supabase/schema.sql`.

### Diubah

- `README.md` ditulis ulang dari awal agar ringkas, terstruktur, dan mudah dipindai;
  detail implementasi internal dipindahkan ke `docs/ARCHITECTURE.md`.
- Struktur `src/lib/` dirapikan sesuai kategori folder:
  - `src/lib/share-target.ts` → `src/lib/pwa/share-target.ts`
  - `src/lib/storage.ts` → `src/lib/supabase/storage.ts`
  - `src/lib/moderation.ts` → `src/lib/security/moderation.ts`
  - `src/lib/maintenance.ts` → `src/lib/security/maintenance.ts`
  - `src/lib/saved-items.ts` → `src/lib/hooks/use-saved-items.ts`
  - `src/lib/visitors.ts` → `src/lib/visitors/index.ts`
- Perhitungan luminansi dan rasio kontras WCAG 2.1 disatukan di `src/lib/utils/color.ts`
  dan dipakai bersama oleh `src/lib/theme.ts`.
- Workflow CI dipindah dari `docs/ci-workflow.yml` ke
  `.github/workflows/ci.yml` agar berjalan otomatis di setiap push dan pull
  request.
- `PublicPostCard` menghitung `reading_minutes` di server tanpa menyertakan HTML
  penuh pada endpoint `/api/tersimpan` dan daftar artikel; rute `/api/og/*`
  mengembalikan `404` untuk slug yang tidak ditemukan.

### Keamanan

- Pembaruan dependensi produksi (`next` & `eslint-config-next` ke `^16.4.5`,
  `zod` ke `^4.6.7`, serta `sanitize-html` ke `^2.18.1`) untuk menutup
  advisory keamanan terbaru pada `npm run audit:prod`.
- Validasi domain layanan Web Push resmi, kunci publik P-256 (`p256dh`/`auth`),
  timeout pengiriman, dan penegakan `banned_ips` pada pendaftaran notifikasi.
- Penguncian `images.remotePatterns` hanya ke host project Supabase aktif tanpa
  redirect, penambahan header HSTS/COOP/CSP dasar, pembacaan hop tepercaya
  `X-Forwarded-For`, serta penolakan mutasi lintas-subdomain `Sec-Fetch-Site`.
- Isolasi kuota percobaan login perangkat tepercaya (`DEVICE_COOKIE`), pencabutan
  `session_version` di server saat logout, pembatasan atribut `class` pada `<code>`
  artikel, isolasi acara draf lintas izin admin, batas kuota PWA Share Target,
  dan pencabutan hak default tabel PostgreSQL (`REVOKE ALL`) di `schema.sql`.

### Migrasi

- Jalankan ulang `supabase/schema.sql` di SQL Editor (idempoten) untuk menerapkan
  pencabutan hak akses default tabel, constraint URL/Web Push, reservasi slug
  `'ringkasan'`, dan indeks pencarian GIN.

## [1.1.0] - 2026-11-09

### Ditambahkan

- Filter Galeri berdasarkan jenis (foto/video) dan kategori, serta filter Blog
  berdasarkan kategori dan `#tag`, lengkap dengan chip yang bisa dihapus.
- Chip kategori dan tag di detail pin dan artikel kini menjadi tautan ke
  daftar yang terfilter.
- Pencarian Spotlight kini juga mencakup **album** dan **agenda** (hanya acara
  yang sudah terbit).
- Tautan dua arah anggota ↔ konten: profil anggota menampilkan media dan
  artikel yang menyebut namanya, dan sebaliknya.
- Komponen bersama `FilterChips` dan `MentionedMembers`, serta helper URL
  `normalizeQueryFilter`/`buildQueryHref`.

### Diubah

- Pagination memakai helper `buildQueryHref` yang sama dengan filter.
- Artikel unggulan disembunyikan saat filter Blog aktif.

### Dihapus

- Dependensi `framer-motion` (seluruh animasi kini CSS murni).
- Kolom usang `visitors.location`, `blog_posts.views`, `media.thumbnail_url`,
  `media_slides.thumbnail_url`, dan `cover_thumbnail_url`. Penghapusan di
  `schema.sql` bersifat idempoten (`drop column if exists`).

### Migrasi

- Jalankan ulang seluruh `supabase/schema.sql` di SQL Editor (simpan backup
  lebih dulu) untuk memperbarui fungsi `search_site` dan menghapus kolom usang.

## [1.0.0] - 2026-11-08

Rilis publik pertama.

### Ditambahkan

- Panel admin untuk mengatur identitas, istilah anggota, warna, logo, hero,
  kontak, dan SEO tanpa mengubah kode.
- Galeri foto/video dengan pin carousel hingga 10 item, unggahan publik
  ber-moderasi, dan komentar.
- Blog dengan editor rich text, cover, kategori, tag, dan status publikasi.
- Album, Agenda dengan hitung mundur live, Koleksi Tersimpan, dan
  "Kenangan hari ini".
- Pencarian Spotlight full-text bahasa Indonesia.
- Dynamic Island untuk navigasi, status proses, notifikasi, dan kontrol musik.
- Playlist audio persisten dengan Media Session.
- PWA dengan share target dan Web Push.
- Sistem motion & kedalaman 3D berbasis CSS dengan dukungan
  `prefers-reduced-motion`.
- Supabase Postgres + Storage dengan RLS, signed upload, dan bucket inbox
  privat untuk kiriman yang belum dimoderasi.

[Unreleased]: https://github.com/diasera/openweb/compare/v1.5.0...HEAD
[1.5.0]: https://github.com/diasera/openweb/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/diasera/openweb/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/diasera/openweb/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/diasera/openweb/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/diasera/openweb/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/diasera/openweb/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/diasera/openweb/compare/661ecf5...v1.1.0
[1.0.0]: https://github.com/diasera/openweb/commit/661ecf5
