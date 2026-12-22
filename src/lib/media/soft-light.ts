const SATURATION = 1.35;
const BLUR_SIGMA = 2.2;
const BLUR_RADIUS = 5;

const WEIGHTS = Array.from({ length: BLUR_RADIUS * 2 + 1 }, (_, index) =>
  Math.exp(-((index - BLUR_RADIUS) ** 2) / (2 * BLUR_SIGMA ** 2)),
);
const WEIGHT_TOTAL = WEIGHTS.reduce((sum, weight) => sum + weight, 0);

/** Kabur satu arah; tepi memakai piksel terluar sehingga tidak menggelap. */
function blurAlong(
  source: Float32Array,
  length: number,
  lines: number,
  step: number,
  lineStep: number,
): Float32Array {
  const result = new Float32Array(source.length);
  for (let line = 0; line < lines; line += 1) {
    for (let at = 0; at < length; at += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        let sum = 0;
        for (const [index, weight] of WEIGHTS.entries()) {
          const near = Math.min(length - 1, Math.max(0, at + index - BLUR_RADIUS));
          sum += source[line * lineStep + near * step + channel]! * weight;
        }
        result[line * lineStep + at * step + channel] = sum / WEIGHT_TOTAL;
      }
    }
  }
  return result;
}

/**
 * Ubah foto mungil (sekitar 32px, RGBA) menjadi bidang warna: detailnya hilang
 * dan warnanya sedikit dikuatkan. Dikerjakan sekali per foto, jadi peramban
 * tidak perlu menghitung blur layar penuh tiap bingkai saat halaman digulir.
 */
export function softenPixels(data: Uint8ClampedArray, width: number, height: number) {
  const across = blurAlong(Float32Array.from(data), width, height, 4, width * 4);
  const soft = blurAlong(across, height, width, width * 4, 4);
  for (let i = 0; i < data.length; i += 4) {
    const gray = soft[i]! * 0.299 + soft[i + 1]! * 0.587 + soft[i + 2]! * 0.114;
    for (let channel = i; channel < i + 3; channel += 1) {
      data[channel] = gray + (soft[channel]! - gray) * SATURATION;
    }
  }
}
