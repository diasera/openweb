/**
 * Utilitas matematika & fisika murni untuk seluruh panggung 3D aplikasi
 * (Pola Sarang Laba-Laba: bebas dependensi Three.js agar mudah diuji unit).
 */

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Redaman eksponensial independen frame-rate (60Hz maupun 120Hz terasa sama).
 */
export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  if (dt <= 0) return current;
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/**
 * Batas DPR adaptif: desktop tajam hingga 1.75×, perangkat sentuh dibatasi 1.35×
 * agar GPU ponsel tetap dingin dan scroll 60–120fps tidak terganggu.
 */
export function computeAdaptiveDpr(
  devicePixelRatio: number,
  isCoarseTouch: boolean,
  maxDesktop = 1.75,
  maxTouch = 1.35,
): number {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;
  return clamp(safeDpr, 1, isCoarseTouch ? maxTouch : maxDesktop);
}

/** Abaikan satu frame tersendat, jeda tab, dan layar stabil 30 Hz. */
export function createScrollFrameBudget() {
  let samples = 0;
  let slow = 0;
  return (deltaMs: number) => {
    if (deltaMs <= 0 || deltaMs > 250) {
      samples = slow = 0;
      return false;
    }
    if (deltaMs >= 40) slow++;
    if (++samples < 12) return false;
    const overloaded = slow >= 6;
    samples = slow = 0;
    return overloaded;
  };
}

/**
 * Membungkus sudut (radian) ke rentang [-π, π] agar animasi putar/balik kartu
 * selalu mengambil lintasan sudut terpendek.
 */
export function normalizeAnglePi(angle: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = (angle + Math.PI) % twoPi;
  if (wrapped < 0) wrapped += twoPi;
  return wrapped - Math.PI;
}

export interface AngularInertiaState {
  rotX: number;
  rotY: number;
  velX: number;
  velY: number;
}

export interface AngularInertiaOptions {
  /** Gaya gesek udara (lebih besar = berhenti lebih cepat). */
  friction?: number;
  /** Batas sudut pitch vertikal rotX (radian). */
  maxPitch?: number;
  /** Kecepatan putar idle halus pada sumbu Y saat tidak disentuh (rad/detik). */
  idleSpinY?: number;
  /** Kembalikan rotX mendekati 0 secara halus saat dilepas. */
  pitchReturn?: number;
  dragging?: boolean;
}

/**
 * Memajukan simulasi inersia rotasi 3D untuk Kartu ID, Medali Komunitas,
 * dan Kristal Kilas Balik dengan gerak berbobot seperti benda fisik.
 */
export function stepAngularInertia(
  state: AngularInertiaState,
  dt: number,
  options: AngularInertiaOptions = {},
): AngularInertiaState {
  const safeDt = clamp(dt, 0, 0.05);
  const {
    friction = 4.6,
    maxPitch = 0.58,
    idleSpinY = 0,
    pitchReturn = 2.2,
    dragging = false,
  } = options;

  if (dragging) {
    return {
      rotX: clamp(state.rotX, -maxPitch, maxPitch),
      rotY: state.rotY,
      velX: state.velX,
      velY: state.velY,
    };
  }

  const decay = Math.exp(-friction * safeDt);
  const velX = Math.abs(state.velX) < 0.0004 ? 0 : state.velX * decay;
  const velY = Math.abs(state.velY) < 0.0004 ? 0 : state.velY * decay;

  let rotX = state.rotX + velX * safeDt;
  if (pitchReturn > 0) {
    rotX = damp(rotX, 0, pitchReturn, safeDt);
  }
  rotX = clamp(rotX, -maxPitch, maxPitch);

  const rotY = state.rotY + (velY + idleSpinY) * safeDt;
  return { rotX, rotY, velX, velY };
}

export interface GalleryArcPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotZ: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

/**
 * Menghitung posisi spasial 3D melengkung (terinspirasi galeri Z-space Heyday
 * dan lengkung ruang 3D spasial) untuk kartu galeri pada indeks tertentu.
 */
export function computeGalleryArcTransform(
  index: number,
  activeFloat: number,
  aspectRatio: number,
): GalleryArcPlacement {
  const offset = index - activeFloat;
  const absOffset = Math.abs(offset);
  if (absOffset > 4.4) {
    return {
      x: offset > 0 ? 12 : -12,
      y: -0.6,
      z: -6,
      rotY: offset > 0 ? -0.9 : 0.9,
      rotZ: 0,
      scale: 0.65,
      opacity: 0,
      visible: false,
    };
  }

  const compact = aspectRatio < 1.05;
  const spacing = compact ? 1.85 : 2.28;
  const radius = compact ? 4.4 : 5.6;
  const angle = clamp(offset * (compact ? 0.34 : 0.31), -1.32, 1.32);

  // Lengkung cekung menghadap penonton: kartu tengah maju ke depan (+Z),
  // kartu samping melengkung lembut ke belakang & sedikit miring ke arah tengah.
  const x = Math.sin(angle) * radius * 0.72 + offset * spacing * 0.42;
  const z = (Math.cos(angle) - 1) * radius * 0.85 - absOffset * 0.48;
  const y = -Math.min(0.45, absOffset * absOffset * 0.025);
  const rotY = -angle * 0.88;
  const rotZ = clamp(-offset * 0.018, -0.06, 0.06);
  const scale = clamp(1.06 - absOffset * 0.11, 0.68, 1.06);
  const opacity = clamp(1 - Math.max(0, absOffset - 1.6) * 0.34, 0, 1);

  return { x, y, z, rotY, rotZ, scale, opacity, visible: opacity > 0.02 };
}
