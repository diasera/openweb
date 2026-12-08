"use client";

import { memo, useEffect, useRef } from "react";
import {
  observeDomThemeChanges,
  readDomThemePalette,
  type DomThemePalette,
} from "@/lib/theme/dom-palette";

const VERTEX_SHADER = `#version 300 es
precision highp float;
out vec2 vUv;

void main() {
  // Segitiga layar penuh tanpa VBO tambahan (3 vertex menutup -1..1).
  vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = pos;
  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;

in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uRes;
uniform float uDark;
uniform float uAudio;
uniform float uWarmth;
uniform vec3 uBg;
uniform vec3 uGlowA;
uniform vec3 uGlowB;
uniform vec3 uGlowC;
uniform vec3 uPrimary;
uniform vec3 uAccent;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Aliran fluida organik multi-harmonik (domain warping mulus, 0 garis kotak/grid).
vec2 fluidWarp(vec2 p, float t) {
  vec2 q = vec2(
    sin(p.y * 1.65 + t * 0.28) + cos(p.x * 1.15 - t * 0.21),
    cos(p.x * 1.55 - t * 0.24) + sin(p.y * 1.25 + t * 0.19)
  );
  vec2 r = p + 0.34 * q;
  vec2 s = vec2(
    sin(r.y * 2.1 - r.x * 0.8 + t * 0.17),
    cos(r.x * 1.9 + r.y * 0.9 - t * 0.15)
  );
  return r + 0.22 * s;
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  float t = uTime;
  vec2 w1 = fluidWarp(p * 1.12, t);
  vec2 w2 = fluidWarp(p * 0.86 + vec2(0.7, -0.45), -t * 0.82);

  // Empat pita sutra cair organik yang saling melintasi lembut di balik kaca bening.
  float waveA = 0.5 + 0.5 * sin(w1.x * 1.85 + w1.y * 1.15 + 0.4);
  float waveB = 0.5 + 0.5 * cos(w1.y * 1.75 - w2.x * 1.35 - 0.6);
  float waveC = 0.5 + 0.5 * sin(w2.x * 1.45 + w2.y * 1.65 + 1.2);
  float waveP = 0.5 + 0.5 * cos((w1.x - w2.y) * 1.55 + 0.9);

  // Fokus radial organik di sudut & tengah agar setiap sudut kaca menangkap bias warna berbeda.
  float lobeA = smoothstep(1.22, 0.04, length(p - vec2(0.42 * aspect, 0.36) + 0.14 * sin(vec2(t * 0.19, t * 0.23))));
  float lobeB = smoothstep(1.26, 0.04, length(p - vec2(-0.38 * aspect, 0.24) + 0.14 * cos(vec2(t * 0.17, t * 0.21))));
  float lobeC = smoothstep(1.16, 0.06, length(p - vec2(-0.28 * aspect, -0.44) + 0.14 * sin(vec2(t * 0.22, -t * 0.16))));
  float lobeP = smoothstep(1.08, 0.08, length(p - vec2(0.44 * aspect, -0.42) + 0.12 * cos(vec2(-t * 0.18, t * 0.24))));

  // Kaustik cahaya sutra miring halus (bukan garis tajam) agar kelengkungan lensa kaca terbaca.
  float silk = pow(smoothstep(0.24, 0.96, 0.5 + 0.5 * sin(w1.x * 2.6 - w2.y * 2.1 + 0.5)), 2.2);

  vec3 col;
  if (uDark < 0.5) {
    // Mode Terang: sutra langit-air jernih (sky-aqua, sapphire-lavender, & sentuhan hangat tipis)
    // agar kaca bening 0% fill membiaskan warna segar sementara teks gelap tetap >= 5.5:1 (WCAG 2.2 AA).
    vec3 pastelA = mix(vec3(0.92, 0.97, 1.0), uGlowA, 0.48);
    vec3 pastelB = mix(vec3(0.93, 0.95, 1.0), uGlowB, 0.44);
    vec3 pastelC = mix(vec3(0.99, 0.94, 0.98), uGlowC, 0.32);
    vec3 pastelP = mix(vec3(1.0, 0.95, 0.96), mix(uPrimary, uAccent, 0.5), 0.22);

    col = mix(uBg, vec3(0.94, 0.97, 1.0), 0.36);
    col = mix(col, pastelA, clamp(lobeA * (0.56 + 0.38 * waveA), 0.0, 0.82));
    col = mix(col, pastelB, clamp(lobeB * (0.48 + 0.36 * waveB), 0.0, 0.72));
    col = mix(col, pastelC, clamp(lobeC * (0.28 + 0.24 * waveC), 0.0, 0.44));
    col = mix(col, pastelP, clamp(lobeP * (0.22 + 0.20 * waveP), 0.0, 0.34));
    // Puncak cahaya sutra putih-langit + denyut halus audio 4D & sentuhan golden-hour circadian.
    col = mix(col, vec3(0.985, 0.994, 1.0), silk * (0.32 + uAudio * 0.16));
    col = mix(col, vec3(1.0, 0.955, 0.89), clamp(uWarmth * 0.42 * lobeA, 0.0, 0.14));
    // Jaga lantai terang minimal agar kontras teks di semua zona tetap nyaman dibaca.
    col = max(col, vec3(0.75, 0.80, 0.88));
  } else {
    // Mode Gelap: obsidian pekat OLED dengan pita aurora bioluminesen terfokus & tajam.
    col = uBg * 0.82;
    col += uGlowA * (pow(lobeA, 1.35) * (0.12 + 0.14 * waveA + uAudio * 0.06));
    col += uGlowB * (pow(lobeB, 1.35) * (0.11 + 0.13 * waveB + uAudio * 0.05));
    col += uGlowC * (pow(lobeC, 1.55) * (0.09 + 0.10 * waveC));
    col += mix(uPrimary, uAccent, 0.5) * (pow(lobeP, 1.55) * (0.10 + 0.09 * waveP));
    col += mix(uGlowA, uGlowB, waveB) * (silk * (0.055 + uAudio * 0.055));
    // Jaga langit-langit gelap agar kontras OLED & kilau tepi kaca tetap dramatis (>= 8:1).
    col = min(col, vec3(0.20, 0.23, 0.32));
  }

  // Dither segitiga sub-bit agar transisi warna mulus 100% tanpa banding 8-bit.
  float dither = (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  fragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
}
`;

const APPEARANCE_EVENT = "openweb:appearance-updated";

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Dinding kanvas fluida organik berbasis GLSL (`#version 300 es` WebGL2) tunggal
 * di belakang seluruh aplikasi (Pola Sarang Laba-Laba).
 *
 * - Menggambar pita sutra cahaya cair tanpa garis kotak/grid sedikit pun agar
 *   kaca bening tembus pandang (`--lg-transparency: 1`) membiaskan warna nyata.
 * - Otomatis mengikuti 5 preset tema Admin, warna merek, & mode Terang/Gelap.
 * - Resolusi internal ringan (maks 360px, upscaled halus di GPU), berhenti saat
 *   tab tersembunyi atau `prefers-reduced-motion: reduce`, dan jatuh mulus ke
 *   aurora CSS `body::before` bila WebGL2 tidak tersedia.
 */
export const LiquidBackdrop = memo(function LiquidBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const highContrast = window.matchMedia("(prefers-contrast: more)");
    const forcedColors = window.matchMedia("(forced-colors: active)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (highContrast.matches || forcedColors.matches) return;

    let cancelled = false;
    let cleanupWebgl: (() => void) | null = null;

    const initWebgl = () => {
      if (cancelled) return;
      const gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        desynchronized: true,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      });
      if (!gl) return;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return;
      }

      const program = gl.createProgram();
      if (!program) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return;
      }
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return;
      }

      const vao = gl.createVertexArray();
      const uTime = gl.getUniformLocation(program, "uTime");
      const uRes = gl.getUniformLocation(program, "uRes");
      const uDark = gl.getUniformLocation(program, "uDark");
      const uAudio = gl.getUniformLocation(program, "uAudio");
      const uWarmth = gl.getUniformLocation(program, "uWarmth");
      const uBg = gl.getUniformLocation(program, "uBg");
      const uGlowA = gl.getUniformLocation(program, "uGlowA");
      const uGlowB = gl.getUniformLocation(program, "uGlowB");
      const uGlowC = gl.getUniformLocation(program, "uGlowC");
      const uPrimary = gl.getUniformLocation(program, "uPrimary");
      const uAccent = gl.getUniformLocation(program, "uAccent");

      let palette: DomThemePalette = readDomThemePalette();
      let rafId = 0;
      let lastDraw = 0;
      let elapsed = 0;
      let contextLost = false;
      let revealed = false;

      const isEco = () => document.documentElement.dataset.spatial === "eco";

      const uploadPaletteUniforms = () => {
        if (contextLost || gl.isContextLost()) return;
        gl.useProgram(program);
        gl.uniform1f(uDark, palette.dark ? 1 : 0);
        gl.uniform3fv(uBg, palette.bg);
        gl.uniform3fv(uGlowA, palette.glowA);
        gl.uniform3fv(uGlowB, palette.glowB);
        gl.uniform3fv(uGlowC, palette.glowC);
        gl.uniform3fv(uPrimary, palette.primary);
        gl.uniform3fv(uAccent, palette.accent);
      };

      const syncSize = () => {
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        const scale = Math.min(1, 360 / Math.max(vw, vh));
        const w = Math.max(64, Math.round(vw * scale));
        const h = Math.max(64, Math.round(vh * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.useProgram(program);
        gl.uniform2f(uRes, w, h);
      };

      const draw = (timeSec: number) => {
        if (contextLost || gl.isContextLost()) return;
        const rootStyle = document.documentElement.style;
        const audioEnergy = Math.max(
          0,
          Math.min(1, Number(rootStyle.getPropertyValue("--audio-energy")) || 0),
        );
        const circadianWarmth = Math.max(
          0,
          Math.min(0.4, Number(rootStyle.getPropertyValue("--circadian-warmth")) || 0),
        );
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform1f(uTime, timeSec);
        gl.uniform1f(uAudio, audioEnergy);
        gl.uniform1f(uWarmth, circadianWarmth);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
        if (!revealed) {
          revealed = true;
          canvas.style.opacity = "1";
          document.documentElement.dataset.backdropWebgl = "ready";
        }
      };

      const stopLoop = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      const loop = (now: number) => {
        rafId = 0;
        if (document.hidden || reducedMotion.matches || isEco() || contextLost) return;
        if (now - lastDraw >= 32) {
          const dt = lastDraw ? Math.min(0.1, (now - lastDraw) / 1000) : 0;
          lastDraw = now;
          elapsed += dt;
          draw(elapsed);
        }
        rafId = requestAnimationFrame(loop);
      };

      const startOrPaint = () => {
        if (contextLost) return;
        syncSize();
        uploadPaletteUniforms();
        draw(elapsed);
        if (!document.hidden && !reducedMotion.matches && !isEco() && !rafId) {
          lastDraw = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      };

      const onVisibility = () => {
        if (document.hidden) stopLoop();
        else startOrPaint();
      };

      const onResize = () => {
        syncSize();
        draw(elapsed);
      };

      const onContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        stopLoop();
        revealed = false;
        canvas.style.opacity = "0";
        delete document.documentElement.dataset.backdropWebgl;
      };

      const onMotionOrEcoChange = () => {
        if (reducedMotion.matches || isEco()) {
          stopLoop();
          draw(elapsed);
        } else {
          startOrPaint();
        }
      };

      const unobserveTheme = observeDomThemeChanges((next) => {
        palette = next;
        uploadPaletteUniforms();
        draw(elapsed);
      });

      window.addEventListener("resize", onResize, { passive: true });
      window.addEventListener(APPEARANCE_EVENT, onMotionOrEcoChange);
      document.addEventListener("visibilitychange", onVisibility);
      canvas.addEventListener("webglcontextlost", onContextLost);
      reducedMotion.addEventListener("change", onMotionOrEcoChange);

      startOrPaint();

      cleanupWebgl = () => {
        stopLoop();
        unobserveTheme();
        window.removeEventListener("resize", onResize);
        window.removeEventListener(APPEARANCE_EVENT, onMotionOrEcoChange);
        document.removeEventListener("visibilitychange", onVisibility);
        canvas.removeEventListener("webglcontextlost", onContextLost);
        reducedMotion.removeEventListener("change", onMotionOrEcoChange);
        delete document.documentElement.dataset.backdropWebgl;
        if (!gl.isContextLost()) {
          if (vao) gl.deleteVertexArray(vao);
          gl.deleteProgram(program);
        }
      };
    };

    // Tunda kompilasi shader WebGL2 sejenak ke waktu idle agar hidrasi & LCP tidak terblokir
    // (aurora CSS `body::before` langsung menutup frame pertama 1:1).
    let idleId = 0;
    let timerId = 0;
    const ric = (window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }).requestIdleCallback;
    const cic = (window as unknown as {
      cancelIdleCallback?: (id: number) => void;
    }).cancelIdleCallback;

    if (ric) {
      idleId = ric(initWebgl, { timeout: 220 });
    } else {
      timerId = window.setTimeout(initWebgl, 32);
    }

    return () => {
      cancelled = true;
      if (idleId && cic) cic(idleId);
      if (timerId) window.clearTimeout(timerId);
      cleanupWebgl?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-liquid-backdrop
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full opacity-0 transition-opacity duration-500 forced-colors:hidden contrast-more:hidden"
    />
  );
});
