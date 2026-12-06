/**
 * Mesin optik Liquid Glass murni (Pola Sarang Laba-Laba, 100% MIT tanpa dependensi).
 *
 * Mengimplementasikan fisika optik kaca nyata untuk SVG `<feDisplacementMap>`
 * dan lapisan pantulan Fresnel:
 * 1. Profil permukaan `convex_squircle` ala iOS 26: f(t) = (1 - (1 - t)^4)^(1/4)
 * 2. Hukum Pembiasan Snell-Descartes (n_udara = 1.0 -> n_kaca = 1.50)
 * 3. Signed Distance Field rounded-rectangle 2D sesuai rasio dimensi elemen asli
 * 4. Peta Specular Rim Fresnel terarah (cahaya utama kiri-atas + pantulan balik)
 *
 * Hasil di-cache (LRU) per kombinasi dimensi terkuantisasi agar 0ms per frame.
 */

export type LiquidGlassVariant = "clear" | "orb" | "panel";

export interface LiquidGlassPreset {
  bezelWidth: number;
  thickness: number;
  ior: number;
  blurStdDev: number;
  saturation: number;
  aberration: number;
  specularStrength: number;
  scaleBoost: number;
}

export const LIQUID_GLASS_PRESETS: Record<LiquidGlassVariant, LiquidGlassPreset> = {
  /** Kaca cair bening untuk Top Bar, Tab Bar, Dock, dan kapsul navigasi. */
  clear: {
    bezelWidth: 18,
    thickness: 26,
    ior: 1.5,
    blurStdDev: 1.15,
    saturation: 1.65,
    aberration: 0.085,
    specularStrength: 0.92,
    scaleBoost: 1.18,
  },
  /** Lensa kubah bulat untuk tombol aksi +, tombol ikon, dan kontrol melingkar. */
  orb: {
    bezelWidth: 22,
    thickness: 28,
    ior: 1.52,
    blurStdDev: 0.75,
    saturation: 1.75,
    aberration: 0.1,
    specularStrength: 1.0,
    scaleBoost: 1.25,
  },
  /** Panel kaca tebal untuk Expanded Dynamic Island, Modal, Sheet, dan Popover. */
  panel: {
    bezelWidth: 26,
    thickness: 30,
    ior: 1.48,
    blurStdDev: 3.4,
    saturation: 1.5,
    aberration: 0.065,
    specularStrength: 0.85,
    scaleBoost: 1.05,
  },
};

export interface LiquidGlassMaps {
  displacementUrl: string;
  specularUrl: string;
  maxDisplacement: number;
  width: number;
  height: number;
}

/** Profil ketinggian permukaan `convex_squircle` f(t) = (1 - (1 - t)^4)^(1/4). */
export function convexSquircleHeight(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  const m = 1 - u;
  return Math.pow(Math.max(0, 1 - m * m * m * m), 0.25);
}

/**
 * Menghitung kurva simpangan sinar 1D berbasis Hukum Snell sepanjang bezel
 * (`t = 0` di tepi luar -> `t = 1` di bidang datar bagian dalam).
 */
export function computeSnellBezelProfile(
  bezelWidth: number,
  thickness: number,
  ior = 1.5,
  samples = 128,
): { profile: Float32Array; maxDisplacement: number } {
  const raw = new Float32Array(samples);
  const eps = 1 / (samples * 2);
  let maxDisp = 0.001;

  for (let i = 0; i < samples; i += 1) {
    // Hindari singularitas turunan persis di t = 0 dengan offset tipis.
    const t = Math.max(0.012, (i + 0.5) / samples);
    const h = convexSquircleHeight(t);
    const h0 = convexSquircleHeight(Math.max(0.004, t - eps));
    const h1 = convexSquircleHeight(Math.min(1, t + eps));
    const slope = Math.max(0, (h1 - h0) / (2 * eps));

    const theta1 = Math.min(1.46, Math.atan(slope));
    const sinTheta2 = Math.min(0.995, Math.sin(theta1) / ior);
    const theta2 = Math.asin(sinTheta2);
    const rayLength = h * bezelWidth + thickness;
    const deflect = Math.max(0, rayLength * Math.tan(theta1 - theta2));

    raw[i] = deflect;
    if (deflect > maxDisp) maxDisp = deflect;
  }

  const profile = new Float32Array(samples);
  for (let i = 0; i < samples; i += 1) {
    profile[i] = raw[i]! / maxDisp;
  }

  return { profile, maxDisplacement: maxDisp };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const MAX_CACHE = 48;
const mapCache = new Map<string, LiquidGlassMaps>();

function quantize(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

/**
 * Deteksi mesin Blink/Chromium desktop (`pointer: fine`) yang menjalankan
 * `backdrop-filter: url(#svg)` dengan mulus. Perangkat sentuh mobile
 * (`hover: none` & `pointer: coarse`) sengaja memakai `backdrop-filter: blur()`
 * native compositor agar scroll foto/halaman tetap terkunci 60–120fps tanpa lag GPU.
 */
export function supportsChromiumBackdropSvg(): boolean {
  if (typeof window === "undefined" || typeof CSS === "undefined") return false;
  if (!CSS.supports("backdrop-filter", "blur(1px)")) return false;
  if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) {
    return false;
  }
  const win = window as Window & { chrome?: unknown };
  const nav = navigator as Navigator & { userAgentData?: unknown };
  if (Boolean(win.chrome) || Boolean(nav.userAgentData)) return true;
  const ua = navigator.userAgent;
  return (
    /(?:Chrome|Chromium|HeadlessChrome|Edg)\//.test(ua) &&
    !/Firefox\//.test(ua)
  );
}

export interface LiquidGlassBuffers {
  displacement: Uint8ClampedArray;
  specular: Uint8ClampedArray;
  maxDisplacement: number;
  width: number;
  height: number;
}

const IS_LITTLE_ENDIAN =
  new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 0x04;

function packRgba(r: number, g: number, b: number, a: number): number {
  return IS_LITTLE_ENDIAN
    ? ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)
    : ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255);
}

/**
 * Generator buffer RGBA murni (Zero-GC single-pass `Uint32Array` + precomputed LUT)
 * untuk peta pembiasan Hukum Snell & peta pantulan Fresnel 2D.
 * Dapat diuji deterministik di lingkungan Node tanpa DOM canvas.
 */
export function generateLiquidGlassBuffers({
  width,
  height,
  radius,
  variant = "clear",
}: {
  width: number;
  height: number;
  radius: number;
  variant?: LiquidGlassVariant;
}): LiquidGlassBuffers {
  const qW = Math.min(1440, quantize(Math.max(36, width), 16));
  const qH = Math.min(960, quantize(Math.max(32, height), 8));
  const maxR = Math.min(qW, qH) * 0.5;
  const qR = Math.min(maxR, Math.max(8, Math.round(radius / 4) * 4));
  const preset = LIQUID_GLASS_PRESETS[variant];

  const maxEdge = variant === "panel" ? 320 : 640;
  const scale = Math.min(1, maxEdge / Math.max(qW, qH));
  const cw = Math.max(36, Math.round(qW * scale));
  const ch = Math.max(28, Math.round(qH * scale));
  const cr = Math.min(Math.min(cw, ch) * 0.5, qR * scale);

  const rawBezel =
    variant === "orb"
      ? Math.min(qW, qH) * 0.44
      : Math.min(preset.bezelWidth, Math.min(qW, qH) * 0.44);
  const bezelTex = Math.max(4, rawBezel * scale);

  const { profile, maxDisplacement } = computeSnellBezelProfile(
    rawBezel,
    preset.thickness,
    preset.ior,
  );
  const sampleCount = profile.length;

  // Precompute kurva profil rim & bibir kristal 1D agar 0 smoothstep di loop 2D
  const rimLut = new Float32Array(sampleCount);
  const lipLut = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / (sampleCount - 1);
    rimLut[i] = smoothstep(0, 0.14, t) * (1 - smoothstep(0.16, 0.72, t));
    lipLut[i] = 1 - smoothstep(0.02, 0.22, t);
  }

  const pixelCount = cw * ch;
  const dispBuf = new ArrayBuffer(pixelCount * 4);
  const specBuf = new ArrayBuffer(pixelCount * 4);
  const disp32 = new Uint32Array(dispBuf);
  const spec32 = new Uint32Array(specBuf);

  const neutralDisp = packRgba(128, 128, 128, 255);
  const transparentSpec = packRgba(248, 252, 255, 0);
  disp32.fill(neutralDisp);
  spec32.fill(transparentSpec);

  const halfW = cw * 0.5;
  const halfH = ch * 0.5;
  const bx = Math.max(0, halfW - cr);
  const by = Math.max(0, halfH - cr);
  const invBezel = 1 / bezelTex;
  const maxSampleIdx = sampleCount - 1;

  // Vektor arah cahaya utama kiri-atas (-54°) & pantulan kanan-bawah
  const lx1 = -0.58;
  const ly1 = -0.815;
  const lx2 = 0.52;
  const ly2 = 0.854;
  const specStrength = preset.specularStrength;

  for (let y = 0; y < ch; y += 1) {
    const py = y + 0.5 - halfH;
    const qy = Math.abs(py) - by;
    const oy = qy > 0 ? qy : 0;
    const oy2 = oy * oy;
    const rowOff = y * cw;

    for (let x = 0; x < cw; x += 1) {
      const px = x + 0.5 - halfW;
      const qx = Math.abs(px) - bx;
      const ox = qx > 0 ? qx : 0;
      const outLen = Math.sqrt(ox * ox + oy2);
      const sd = (qx > qy ? (qx < 0 ? qx : 0) : qy < 0 ? qy : 0) + outLen - cr;

      if (sd >= 0) continue;
      const distFromEdge = -sd;
      if (distFromEdge >= bezelTex) continue;

      let nx = 0;
      let ny = 0;
      if (outLen > 0.0001) {
        const invLen = 1 / outLen;
        nx = ox * invLen * (px < 0 ? -1 : 1);
        ny = oy * invLen * (py < 0 ? -1 : 1);
      } else if (qx > qy) {
        nx = px < 0 ? -1 : 1;
      } else {
        ny = py < 0 ? -1 : 1;
      }

      const t = distFromEdge * invBezel;
      const idxF = t * maxSampleIdx;
      const i0 = idxF | 0;
      const i1 = i0 < maxSampleIdx ? i0 + 1 : maxSampleIdx;
      const frac = idxF - i0;

      const p0 = profile[i0] ?? 0;
      const mag = p0 + ((profile[i1] ?? p0) - p0) * frac;
      const dx = -nx * mag;
      const dy = -ny * mag;

      const rCh = Math.max(0, Math.min(255, (128.5 + dx * 127) | 0));
      const gCh = Math.max(0, Math.min(255, (128.5 + dy * 127) | 0));
      disp32[rowOff + x] = packRgba(rCh, gCh, 128, 255);

      const rim = rimLut[i0] ?? 0;
      const crispLip = lipLut[i0] ?? 0;
      const dotTop = nx * lx1 + ny * ly1;
      const dotBottom = nx * lx2 + ny * ly2;
      const topPos = dotTop > 0 ? dotTop : 0;
      const botPos = dotBottom > 0 ? dotBottom : 0;

      const primaryGlint = topPos * topPos * rim * 0.78;
      const counterGlint = botPos * botPos * rim * 0.34;
      const ambientFresnel = crispLip * (0.24 + 0.32 * topPos);
      const specAlpha = (primaryGlint + counterGlint + ambientFresnel) * specStrength;
      const aCh = specAlpha >= 1 ? 255 : specAlpha <= 0 ? 0 : (specAlpha * 255 + 0.5) | 0;
      if (aCh > 0) {
        spec32[rowOff + x] = packRgba(248, 252, 255, aCh);
      }
    }
  }

  return {
    displacement: new Uint8ClampedArray(dispBuf),
    specular: new Uint8ClampedArray(specBuf),
    maxDisplacement: Math.min(54, Math.max(18, maxDisplacement * preset.scaleBoost)),
    width: cw,
    height: ch,
  };
}

/**
 * Menghasilkan pasangan peta PNG (`displacementUrl` + `specularUrl`) sesuai
 * proporsi asli elemen DOM sehingga ketebalan bezel kaca seragam di keempat sisi.
 */
export function getLiquidGlassMaps({
  width,
  height,
  radius,
  variant = "clear",
}: {
  width: number;
  height: number;
  radius: number;
  variant?: LiquidGlassVariant;
}): LiquidGlassMaps | null {
  if (typeof document === "undefined") return null;

  const qW = Math.min(1440, quantize(Math.max(36, width), 16));
  const qH = Math.min(960, quantize(Math.max(32, height), 8));
  const maxR = Math.min(qW, qH) * 0.5;
  const qR = Math.min(maxR, Math.max(8, Math.round(radius / 4) * 4));
  const cacheKey = `${variant}:${qW}x${qH}:r${qR}`;

  const cached = mapCache.get(cacheKey);
  if (cached) return cached;

  const buffers = generateLiquidGlassBuffers({
    width: qW,
    height: qH,
    radius: qR,
    variant,
  });

  const dispCanvas = document.createElement("canvas");
  dispCanvas.width = buffers.width;
  dispCanvas.height = buffers.height;
  const dispCtx = dispCanvas.getContext("2d");

  const specCanvas = document.createElement("canvas");
  specCanvas.width = buffers.width;
  specCanvas.height = buffers.height;
  const specCtx = specCanvas.getContext("2d");

  if (!dispCtx || !specCtx) return null;

  const dispImg = dispCtx.createImageData(buffers.width, buffers.height);
  dispImg.data.set(buffers.displacement);
  dispCtx.putImageData(dispImg, 0, 0);

  const specImg = specCtx.createImageData(buffers.width, buffers.height);
  specImg.data.set(buffers.specular);
  specCtx.putImageData(specImg, 0, 0);

  const result: LiquidGlassMaps = {
    displacementUrl: dispCanvas.toDataURL("image/png"),
    specularUrl: specCanvas.toDataURL("image/png"),
    maxDisplacement: buffers.maxDisplacement,
    width: qW,
    height: qH,
  };

  if (mapCache.size >= MAX_CACHE) {
    const oldest = mapCache.keys().next().value;
    if (oldest) mapCache.delete(oldest);
  }
  mapCache.set(cacheKey, result);
  return result;
}
