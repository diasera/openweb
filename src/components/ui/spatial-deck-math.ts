/**
 * Matematika murni panggung 3D Spatial Deck / Cover-Flow (Pola Sarang Laba-Laba).
 *
 * Tanpa ketergantungan DOM agar dapat diuji unit secara deterministik serta
 * dipakai ulang oleh Pesan Anonim (Beranda & /pesan) dan dek kartu 3D lainnya.
 */

export interface SpatialDeckSlot {
  /** Apakah kartu berada dalam jarak pandang 3D (maks ±2 slot dari pusat). */
  visible: boolean;
  /** Pergeseran horizontal (px) dari titik pusat panggung. */
  x: number;
  /** Lengkungan vertikal (px) agar sayap kartu membentuk busur ruang halus. */
  y: number;
  /** Kedalaman Z (px): positif menonjol ke depan, negatif mundur ke kedalaman. */
  z: number;
  /** Kemiringan vertikal halus (derajat) saat kartu mundur ke orbit. */
  rotateX: number;
  /** Rotasi sumbu Y (derajat) menghadap pusat panggung 3D. */
  rotateY: number;
  /** Kemiringan kipas organik (derajat) agar kartu samping mengambang natural, bukan kaku datar. */
  rotateZ: number;
  /** Skala perspektif kartu. */
  scale: number;
  /** Opasitas dijaga tinggi (>= 0.84) pada kartu terlihat agar kontras WCAG 2.2 AA aman. */
  opacity: number;
  /** Urutan tumpukan Z kartu. */
  zIndex: number;
}

/** Membungkus indeks ke rentang valid `[0, count - 1]`. */
export function wrapDeckIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

/**
 * Menghitung jarak bertanda terpendek antara kartu `index` dan posisi aktif
 * `active` (boleh pecahan saat pengguna sedang menyeret dek).
 * Untuk jumlah >= 4, jarak melingkar (orbit 3D tanpa ujung); untuk 1–3 kartu,
 * jarak linear agar tidak melompat sisi.
 */
export function shortestDeckOffset(
  index: number,
  active: number,
  count: number,
): number {
  if (count <= 1) return 0;
  let diff = index - active;
  if (count >= 4) {
    const half = count / 2;
    while (diff > half) diff -= count;
    while (diff < -half) diff += count;
  }
  return diff;
}

/**
 * Menghitung transformasi 3D kartu pada busur ruang berdasarkan jarak `offset`
 * dari pusat aktif. Mode `eco` meratakan rotasi Y & kedalaman Z secara elegan.
 */
export function computeSpatialDeckSlot(
  offset: number,
  options: { compact?: boolean; eco?: boolean } = {},
): SpatialDeckSlot {
  const { compact = false, eco = false } = options;
  const abs = Math.abs(offset);
  const sign = Math.sign(offset);

  if (abs > 1.38) {
    return {
      visible: false,
      x: Math.round(sign * (compact ? 340 : 500)),
      y: 28,
      z: -190,
      rotateX: -5,
      rotateY: Math.round(-sign * 46),
      rotateZ: Math.round(sign * 6),
      scale: 0.76,
      opacity: 0,
      zIndex: 1,
    };
  }

  const innerSpread = compact ? 268 : 372;
  const outerSpread = compact ? 156 : 204;
  const x =
    sign *
    (innerSpread * Math.min(abs, 1) + outerSpread * Math.max(0, abs - 1));

  const y = eco ? 0 : -5 + Math.min(28, abs * abs * 21);
  const z = eco ? 0 : 74 - abs * 134 - abs * abs * 14;
  const rotateX = eco ? 0 : -Math.min(5, abs * 3.2);
  const rotateY = eco ? 0 : -sign * Math.min(44, abs * 28);
  const rotateZ = eco ? 0 : sign * Math.min(5.5, abs * 3.8);
  const scale = eco
    ? Math.max(0.88, 1 - abs * 0.06)
    : Math.max(0.78, 1 - abs * 0.12);

  // Jaga opasitas tinggi di kartu terlihat (pusat & sayap ±1) agar kontras WCAG 2.2 AA selalu lulus;
  // baru memudar halus di luar ambang 1.08 saat kartu masuk/keluar tepi panggung.
  const fadeTail = abs > 1.08 ? Math.max(0, 1 - (abs - 1.08) / 0.3) : 1;
  const baseOpacity = abs <= 0.1 ? 1 : 0.94;
  const opacity = Number((baseOpacity * fadeTail).toFixed(3));
  const zIndex = Math.max(1, Math.round(30 - abs * 12));

  return {
    visible: true,
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
    z: Number(z.toFixed(1)),
    rotateX: Number(rotateX.toFixed(2)),
    rotateY: Number(rotateY.toFixed(2)),
    rotateZ: Number(rotateZ.toFixed(2)),
    scale: Number(scale.toFixed(3)),
    opacity,
    zIndex,
  };
}

/**
 * Menghitung jumlah lompatan kartu dari momentum lemparan (4D Fling Physics):
 * - Geser biasa: ±1 kartu
 * - Lemparan cepat: ±2 kartu
 * - Lemparan sangat cepat: ±3 kartu (dibatasi agar tetap presisi & dapat diprediksi)
 */
export function resolveDeckFlingSteps(
  dx: number,
  velocityPxPerMs: number,
): number {
  const absV = Math.abs(velocityPxPerMs);
  const absX = Math.abs(dx);
  const dir = velocityPxPerMs !== 0 && absV > 0.22
    ? -Math.sign(velocityPxPerMs)
    : -Math.sign(dx);

  if (absV >= 1.35 || absX >= 250) return dir * 3;
  if (absV >= 0.78 || absX >= 150) return dir * 2;
  if (absV >= 0.28 || absX >= 42) return dir * 1;
  return 0;
}

/**
 * Menghitung lebar kolom (skala 12 kolom desktop) untuk mode Papan secara
 * adaptif terhadap panjang isi tiap kartu sambil mempertahankan urutan persis
 * kiri → kanan dan memastikan setiap baris penuh 12 kolom tanpa celah kosong.
 */
export function computeAdaptiveBoardSpans(
  items: readonly { textLength: number; hasAttachment?: boolean }[],
): number[] {
  const n = items.length;
  if (n === 0) return [];
  if (n === 1) return [6];
  if (n === 2) return [6, 6];

  const desired: number[] = items.map((item) => {
    if (item.textLength > 95) return 6;
    if (item.hasAttachment || item.textLength > 30) return 5;
    if (item.textLength > 14) return 4;
    return 3;
  });

  const spans = new Array<number>(n).fill(4);
  let i = 0;
  while (i < n) {
    const remaining = n - i;
    // Ambil 2 atau 3 kartu per baris; hindari 1 kartu yatim jika sisa = 4 (bagi jadi 2 + 2)
    let take = Math.min(3, remaining);
    if (remaining === 4) {
      take = 2;
    } else if (take === 3 && desired[i]! + desired[i + 1]! + desired[i + 2]! > 13) {
      take = 2;
    }

    const row = desired.slice(i, i + take);
    let sum = row.reduce((acc, v) => acc + v, 0);

    // Kurangi kartu terlebar bila melebihi 12
    while (sum > 12) {
      let maxIdx = 0;
      for (let k = 1; k < row.length; k++) {
        if (row[k]! > row[maxIdx]!) maxIdx = k;
      }
      if (row[maxIdx]! <= 3) break;
      row[maxIdx] = row[maxIdx]! - 1;
      sum -= 1;
    }

    // Tambahkan sisa kolom ke kartu dengan kepadatan teks tertinggi agar pesan singkat tetap proporsional
    while (sum < 12) {
      let bestIdx = 0;
      let bestScore = -1;
      for (let k = 0; k < row.length; k++) {
        if (row[k]! >= 6) continue;
        const lenK =
          Math.max(1, items[i + k]!.textLength) +
          (items[i + k]!.hasAttachment ? 45 : 0);
        const score = lenK / (row[k]! * row[k]!);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = k;
        }
      }
      row[bestIdx] = row[bestIdx]! + 1;
      sum += 1;
    }

    for (let k = 0; k < row.length; k++) {
      spans[i + k] = row[k]!;
    }
    i += take;
  }

  return spans;
}
