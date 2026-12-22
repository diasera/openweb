/**
 * Reaktor Audio 4D Terpusat berbasis Web Audio API `AnalyserNode` (Pola Sarang Laba-Laba).
 *
 * - Membaca energi frekuensi suara asli (`bass`, `mid`, `treble`, `energy`) lalu
 *   menuliskannya langsung ke variabel CSS root (`--audio-*`) tanpa re-render React.
 * - Menerapkan deteksi CORS aman: hanya menyambungkan `AnalyserNode` bila URL
 *   audio berasal dari origin yang sama atau Supabase Storage publik (yang selalu
 *   mengirim `Access-Control-Allow-Origin`), sehingga audio lintas domain tanpa
 *   header CORS tidak pernah dibisukan oleh browser.
 * - Memiliki fallback harmonik lembut saat data FFT tak tersedia agar visual 4D
 *   tetap hidup dengan halus.
 */

export interface AudioBands {
  bass: number;
  mid: number;
  treble: number;
  energy: number;
}

const ZERO_BANDS: AudioBands = { bass: 0, mid: 0, treble: 0, energy: 0 };

/** Elemen yang membaca `--audio-*` di motion.css. */
const AUDIO_VISUALS = ".spatial-audio-alive, .spatial-eq-bar";

/** True bila URL aman dibaca oleh Web Audio API dengan `crossOrigin="anonymous"`. */
export function isCorsSafeAudioUrl(
  url: string,
  pageOrigin?: string,
): boolean {
  if (!url) return false;
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const parsed = new URL(url, pageOrigin ?? "http://localhost");
    if (pageOrigin && parsed.origin === pageOrigin) return true;
    if (
      parsed.hostname.endsWith(".supabase.co") &&
      parsed.pathname.includes("/storage/v1/object/public/")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Menghitung 3 pita frekuensi normalisasi (`0..1`) dari array byte FFT `AnalyserNode`. */
export function computeAudioBands(bins: Uint8Array): AudioBands {
  const n = bins.length;
  if (n === 0) return ZERO_BANDS;

  const bassEnd = Math.max(1, Math.floor(n * 0.22));
  const midEnd = Math.max(bassEnd + 1, Math.floor(n * 0.62));

  const avgRange = (start: number, end: number) => {
    let sum = 0;
    const count = Math.max(1, end - start);
    for (let i = start; i < end && i < n; i += 1) {
      sum += bins[i] ?? 0;
    }
    return Math.max(0, Math.min(1, sum / (count * 255)));
  };

  const bass = Number(avgRange(0, bassEnd).toFixed(3));
  const mid = Number(avgRange(bassEnd, midEnd).toFixed(3));
  const treble = Number(avgRange(midEnd, n).toFixed(3));
  const energy = Number(
    Math.min(1, bass * 0.5 + mid * 0.35 + treble * 0.15).toFixed(3),
  );
  return { bass, mid, treble, energy };
}

export class AudioReactorController {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceAttached = false;
  private bins: Uint8Array<ArrayBuffer> | null = null;
  private rafId = 0;
  private running = false;
  private lastTick = 0;
  private smooth: AudioBands = { ...ZERO_BANDS };
  private silentFrames = 0;
  private lastWrittenSig = "";
  private listenersBound = false;

  private writeRootVars(bands: AudioBands) {
    if (typeof document === "undefined") return;
    const b = bands.bass.toFixed(3);
    const m = bands.mid.toFixed(3);
    const t = bands.treble.toFixed(3);
    const e = bands.energy.toFixed(3);
    const sig = `${b}|${m}|${t}|${e}`;
    if (sig === this.lastWrittenSig) return;
    this.lastWrittenSig = sig;
    const style = document.documentElement.style;
    style.setProperty("--audio-bass", b);
    style.setProperty("--audio-mid", m);
    style.setProperty("--audio-treble", t);
    style.setProperty("--audio-energy", e);
  }

  private tryAttachAnalyser(audio: HTMLAudioElement) {
    if (this.sourceAttached || typeof window === "undefined") return;
    if (audio.crossOrigin !== "anonymous") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      this.ctx = ctx;
      this.analyser = analyser;
      this.bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.sourceAttached = true;
    } catch {
      // Tetap lanjut memakai fallback harmonik halus bila AudioContext dibatasi.
      this.analyser = null;
    }
  }

  /**
   * Variabel di root diwarisi semua elemen, jadi tiap tulisan menghitung ulang
   * gaya seluruh halaman. Tanpa visual yang memakainya (mis. halaman Pin),
   * lagu tetap berbunyi dan halaman tetap ringan.
   */
  private hasVisuals(): boolean {
    return document.querySelector(AUDIO_VISUALS) !== null;
  }

  private isPausedByEnv(): boolean {
    if (typeof document === "undefined") return true;
    return document.hidden || document.documentElement.dataset.spatial === "eco";
  }

  private readonly handleEnvChange = () => {
    if (!this.running) return;
    if (this.isPausedByEnv()) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.smooth = { ...ZERO_BANDS };
      this.writeRootVars(ZERO_BANDS);
    } else if (!this.rafId) {
      this.lastTick = performance.now();
      this.rafId = requestAnimationFrame(this.tickLoop);
    }
  };

  private readonly tickLoop = (now: number) => {
    this.rafId = 0;
    if (!this.running) return;
    if (this.isPausedByEnv()) {
      this.smooth = { ...ZERO_BANDS };
      this.writeRootVars(ZERO_BANDS);
      return;
    }

    if (now - this.lastTick >= 32) {
      this.lastTick = now;
      if (!this.hasVisuals()) {
        this.smooth = { ...ZERO_BANDS };
        this.writeRootVars(ZERO_BANDS);
        this.rafId = requestAnimationFrame(this.tickLoop);
        return;
      }
      let target: AudioBands = ZERO_BANDS;

      if (this.analyser && this.bins) {
        this.analyser.getByteFrequencyData(this.bins);
        target = computeAudioBands(this.bins);
      }

      // Bila FFT kosong (non-CORS audio atau intro senyap), aktifkan pulsa harmonik lembut
      if (target.energy < 0.015) {
        this.silentFrames += 1;
        if (this.silentFrames > 18) {
          const t = now / 1000;
          const bass = 0.28 + 0.24 * Math.sin(t * 2.8);
          const mid = 0.24 + 0.22 * Math.sin(t * 4.1 + 1.1);
          const treble = 0.2 + 0.18 * Math.cos(t * 5.3 + 2.2);
          target = {
            bass,
            mid,
            treble,
            energy: bass * 0.5 + mid * 0.35 + treble * 0.15,
          };
        }
      } else {
        this.silentFrames = 0;
      }

      const k = 0.24;
      this.smooth = {
        bass: this.smooth.bass + (target.bass - this.smooth.bass) * k,
        mid: this.smooth.mid + (target.mid - this.smooth.mid) * k,
        treble: this.smooth.treble + (target.treble - this.smooth.treble) * k,
        energy: this.smooth.energy + (target.energy - this.smooth.energy) * k,
      };
      this.writeRootVars(this.smooth);
    }

    this.rafId = requestAnimationFrame(this.tickLoop);
  };

  private bindListeners() {
    if (this.listenersBound || typeof window === "undefined") return;
    this.listenersBound = true;
    document.addEventListener("visibilitychange", this.handleEnvChange);
    window.addEventListener("openweb:appearance-updated", this.handleEnvChange);
  }

  private unbindListeners() {
    if (!this.listenersBound || typeof window === "undefined") return;
    this.listenersBound = false;
    document.removeEventListener("visibilitychange", this.handleEnvChange);
    window.removeEventListener("openweb:appearance-updated", this.handleEnvChange);
  }

  start(audio: HTMLAudioElement) {
    this.tryAttachAnalyser(audio);
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (this.running) return;
    this.running = true;
    this.silentFrames = 0;
    this.bindListeners();
    if (this.isPausedByEnv()) {
      this.writeRootVars(ZERO_BANDS);
      return;
    }
    this.lastTick = performance.now();
    this.rafId = requestAnimationFrame(this.tickLoop);
  }

  stop() {
    this.running = false;
    this.unbindListeners();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.smooth = { ...ZERO_BANDS };
    this.writeRootVars(ZERO_BANDS);
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.bins = null;
    this.sourceAttached = false;
  }
}
