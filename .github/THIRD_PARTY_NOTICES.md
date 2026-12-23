# Third-Party Notices & Credits

Repository ini berlisensi **MIT**, dan memanfaatkan pustaka sumber terbuka serta
aset pihak ketiga yang tetap tunduk pada lisensi dan hak cipta masing-masing
pembuatnya. Seluruh sumber dan lisensi di bawah ini diverifikasi langsung dari
manifest paket produksi yang terpasang.

## Ringkasan Pustaka Sumber Terbuka

| Pustaka / Aset | Pembuat / Proyek | Lisensi | Sumber Resmi |
| :--- | :--- | :---: | :--- |
| **Next.js** (`next`) | Next.js Contributors | MIT | <https://github.com/vercel/next.js> |
| **React** (`react`, `react-dom`, `server-only`) | React Contributors | MIT | <https://github.com/facebook/react> |
| **Tailwind CSS** (`tailwindcss`) | Tailwind Labs | MIT | <https://github.com/tailwindlabs/tailwindcss> |
| **Motion** (`motion`) | Matt Perry / Motion | MIT | <https://github.com/motiondivision/motion> |
| **Three.js** (`three`) | mrdoob & Three.js Contributors | MIT | <https://github.com/mrdoob/three.js> |
| **@onlymoein/liquidglass** | Moein Saharkhiz | MIT | <https://github.com/onlymoein/liquidglass> |
| **Supabase Storage JS** (`@supabase/storage-js`) | Supabase, Inc. | MIT | <https://github.com/supabase/supabase-js> |
| **node-postgres** (`pg`) | Brian Carlson | MIT | <https://github.com/brianc/node-postgres> |
| **Kysely** (`kysely`) | Sami Koskimäki & Kysely Contributors | MIT | <https://github.com/kysely-org/kysely> |
| **Sertifikat akar Supabase** (`src/lib/db/supabase-ca.mts`) | Supabase, Inc. | Sertifikat publik | <https://supabase.com/docs/guides/platform/ssl-enforcement> |
| **TipTap v3** (`@tiptap/*`) | Tiptap Contributors | MIT | <https://github.com/ueberdosis/tiptap> |
| **Lucide Icons** (`lucide-react`) | Eric Fennis & Lucide Contributors | ISC | <https://github.com/lucide-icons/lucide> |
| **Zod** (`zod`) | Colin McDonnell | MIT | <https://github.com/colinhacks/zod> |
| **jose** (`jose`) | Filip Skokan | MIT | <https://github.com/panva/jose> |
| **sanitize-html** | Apostrophe Technologies, Inc. | MIT | <https://github.com/apostrophecms/sanitize-html> |
| **tus-js-client** | tus Contributors | MIT | <https://github.com/tus/tus-js-client> |
| **clsx** | Luke Edwards | MIT | <https://github.com/lukeed/clsx> |
| **tailwind-merge** | Dany Castillo | MIT | <https://github.com/dcastil/tailwind-merge> |
| **web-push** | Marco Castelluccio | MPL-2.0 | <https://github.com/web-push-libs/web-push> |
| **heic-to** (membundel `libheif`) | Hopper Gee | LGPL-3.0 | <https://github.com/hoppergee/heic-to> |
| **Plus Jakarta Sans** (font WOFF2) | Tokotype | SIL OFL 1.1 | <https://github.com/tokotype/PlusJakartaSans> |

## Catatan Lisensi Khusus

### `heic-to` (LGPL-3.0)

- Package: `heic-to` 1.6.x (membundel `libheif` 1.23.x)
- Project: <https://github.com/hoppergee/heic-to>
- License: LGPL-3.0
- Kegunaan: decoder HEIC/HEIF yang dimuat secara dinamis hanya ketika berkas foto
  HEIC/HEIF perlu dinormalisasi menjadi gambar web portabel.

`heic-to` membundel pustaka `libheif`. Repository ini tidak memodifikasi decoder
tersebut. Distribusi turunan wajib mempertahankan pemberitahuan lisensi dan
memenuhi ketentuan LGPL yang berlaku.

### `web-push` (MPL-2.0)

- Package: `web-push` 3.6.x
- Project: <https://github.com/web-push-libs/web-push>
- License: MPL-2.0
- Kegunaan: pengiriman notifikasi Web Push (VAPID) dari server. Paket digunakan
  tanpa modifikasi kode sumber.

### Plus Jakarta Sans (SIL OFL 1.1)

- File: `src/app/fonts/plus-jakarta-sans-variable.woff2` (subset WOFF2 dari font
  variabel resmi v2.071)
- Project: <https://github.com/tokotype/PlusJakartaSans>
- License: SIL Open Font License 1.1 (`src/app/fonts/OFL.txt`)
- Kegunaan: font display untuk judul. File hanya di-subset ke glyph Latin dan
  dikonversi ke WOFF2; desain glyph tidak diubah. Salinan lisensi wajib ikut
  didistribusikan bersama file font.

## Pemberitahuan Merek Dagang (Trademark Notice)

Proyek ini adalah perangkat lunak sumber terbuka independen dan **tidak
berafiliasi dengan, disponsori oleh, maupun di-endorse oleh** perusahaan atau
pemegang merek mana pun. Seluruh nama layanan, standar protokol, atau merek
pihak ketiga yang disebut semata-mata untuk kebutuhan integrasi teknis (misalnya
tautan ekspor kalender daring, konfigurasi SEO/analitik, media sosial, hosting,
dan deteksi perangkat browser) sepenuhnya merupakan milik pemegang merek
masing-masing.
