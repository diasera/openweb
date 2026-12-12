"use client";

import { memo, useEffect, useRef } from "react";
import { openGraphicsContext } from "@/components/3d/graphics-provider";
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
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

  vec2 w1 = fluidWarp(p * 1.12, uTime);
  vec2 w2 = fluidWarp(p * 0.86 + vec2(0.7, -0.45), -uTime * 0.82);

  float waveA = 0.5 + 0.5 * sin(w1.x * 1.85 + w1.y * 1.15 + 0.4);
  float waveB = 0.5 + 0.5 * cos(w1.y * 1.75 - w2.x * 1.35 - 0.6);
  float waveC = 0.5 + 0.5 * sin(w2.x * 1.45 + w2.y * 1.65 + 1.2);
  float waveP = 0.5 + 0.5 * cos((w1.x - w2.y) * 1.55 + 0.9);

  float lobeA = smoothstep(1.24, 0.04, length(p - vec2(0.42 * aspect, 0.36)));
  float lobeB = smoothstep(1.28, 0.04, length(p - vec2(-0.38 * aspect, 0.24)));
  float lobeC = smoothstep(1.18, 0.06, length(p - vec2(-0.28 * aspect, -0.44)));
  float lobeP = smoothstep(1.1, 0.08, length(p - vec2(0.44 * aspect, -0.42)));

  float silk = pow(smoothstep(0.24, 0.96, 0.5 + 0.5 * sin(w1.x * 2.6 - w2.y * 2.1 + 0.5)), 2.2);

  vec3 col;
  if (uDark < 0.5) {
    // Mode Terang Editorial: latar alabaster-langit jernih dengan pendar warna lembut berkarakter
    // agar kaca kristal optik membiaskan kedalaman nyata sementara teks tetap >= 7:1 (WCAG 2.2 AA).
    vec3 tintA = mix(vec3(0.955, 0.968, 0.985), uGlowA, 0.24);
    vec3 tintB = mix(vec3(0.96, 0.962, 0.985), uGlowB, 0.22);
    vec3 tintC = mix(vec3(0.982, 0.958, 0.972), uGlowC, 0.16);
    vec3 tintP = mix(vec3(0.985, 0.962, 0.958), mix(uPrimary, uAccent, 0.5), 0.12);

    col = mix(uBg, vec3(0.955, 0.96, 0.975), 0.55);
    col = mix(col, tintA, clamp(lobeA * (0.48 + 0.32 * waveA), 0.0, 0.72));
    col = mix(col, tintB, clamp(lobeB * (0.42 + 0.3 * waveB), 0.0, 0.64));
    col = mix(col, tintC, clamp(lobeC * (0.26 + 0.2 * waveC), 0.0, 0.42));
    col = mix(col, tintP, clamp(lobeP * (0.2 + 0.18 * waveP), 0.0, 0.32));
    col = mix(col, vec3(0.988, 0.992, 0.998), silk * 0.22);
    col = mix(col, vec3(1.0, 0.965, 0.91), clamp(uWarmth * 0.36 * lobeA, 0.0, 0.1));
    col = max(col, vec3(0.84, 0.86, 0.91));
  } else {
    // Mode Gelap OLED: obsidian pekat dengan pendar aurora bioluminesen terfokus & tajam.
    col = uBg * 0.85;
    col += uGlowA * (pow(lobeA, 1.38) * (0.14 + 0.12 * waveA));
    col += uGlowB * (pow(lobeB, 1.38) * (0.12 + 0.11 * waveB));
    col += uGlowC * (pow(lobeC, 1.55) * (0.09 + 0.09 * waveC));
    col += mix(uPrimary, uAccent, 0.5) * (pow(lobeP, 1.55) * (0.09 + 0.08 * waveP));
    col += mix(uGlowA, uGlowB, waveB) * (silk * 0.05);
    col = min(col, vec3(0.18, 0.21, 0.30));
  }

  // Dither segitiga sub-bit agar transisi warna mulus 100% tanpa banding 8-bit.
  float dither = (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  fragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
}
`;

const STATIC_PHASE_SEC = 4.2;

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
 * Dinding kanvas sutra optik 0-FPS-idle (Pola Sarang Laba-Laba):
 * - Melukis 1 frame GLSL berdither mulus di desktop (hanya menggambar ulang saat
 *   tema atau ukuran layar berubah — NOL loop `requestAnimationFrame` 31fps yang
 *   memaksa semua `backdrop-filter` re-composite tiap 32ms).
 * - Di perangkat sentuh mobile (`pointer: coarse`), tidak mengalokasikan konteks
 *   WebGL2 sama sekali dan mengandalkan aurora CSS `body::before` 0ms GPU.
 */
export const LiquidBackdrop = memo(function LiquidBackdrop({
  onReady,
  onUnavailable,
}: {
  onReady: () => void;
  onUnavailable: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) return;

    let cancelled = false;
    let cleanupWebgl: (() => void) | null = null;

    const initWebgl = () => {
      if (cancelled) return;
      const gl = openGraphicsContext(canvas, {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: true,
      });
      if (!gl) return onUnavailable();

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return onUnavailable();
      }

      const program = gl.createProgram();
      if (!program) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return onUnavailable();
      }
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return onUnavailable();
      }

      const vao = gl.createVertexArray();
      const uTime = gl.getUniformLocation(program, "uTime");
      const uRes = gl.getUniformLocation(program, "uRes");
      const uDark = gl.getUniformLocation(program, "uDark");
      const uWarmth = gl.getUniformLocation(program, "uWarmth");
      const uBg = gl.getUniformLocation(program, "uBg");
      const uGlowA = gl.getUniformLocation(program, "uGlowA");
      const uGlowB = gl.getUniformLocation(program, "uGlowB");
      const uGlowC = gl.getUniformLocation(program, "uGlowC");
      const uPrimary = gl.getUniformLocation(program, "uPrimary");
      const uAccent = gl.getUniformLocation(program, "uAccent");

      let palette: DomThemePalette = readDomThemePalette();
      let contextLost = false;
      let resizeTimer = 0;

      const paintStaticFrame = () => {
        if (contextLost || gl.isContextLost()) return;
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        const scale = Math.min(1, 360 / Math.max(vw, vh));
        const w = Math.max(64, Math.round(vw * scale));
        const h = Math.max(64, Math.round(vh * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const circadianWarmth = Math.max(
          0,
          Math.min(
            0.4,
            Number(document.documentElement.style.getPropertyValue("--circadian-warmth")) || 0,
          ),
        );
        gl.viewport(0, 0, w, h);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform1f(uTime, STATIC_PHASE_SEC);
        gl.uniform2f(uRes, w, h);
        gl.uniform1f(uDark, palette.dark ? 1 : 0);
        gl.uniform1f(uWarmth, circadianWarmth);
        gl.uniform3fv(uBg, palette.bg);
        gl.uniform3fv(uGlowA, palette.glowA);
        gl.uniform3fv(uGlowB, palette.glowB);
        gl.uniform3fv(uGlowC, palette.glowC);
        gl.uniform3fv(uPrimary, palette.primary);
        gl.uniform3fv(uAccent, palette.accent);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
        canvas.style.opacity = "1";
        document.documentElement.dataset.backdropWebgl = "ready";
      };

      const onResize = () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(paintStaticFrame, 120);
      };

      const onContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        canvas.style.opacity = "0";
        delete document.documentElement.dataset.backdropWebgl;
        onUnavailable();
      };

      const unobserveTheme = observeDomThemeChanges((next) => {
        palette = next;
        paintStaticFrame();
      });

      window.addEventListener("resize", onResize, { passive: true });
      canvas.addEventListener("webglcontextlost", onContextLost);
      paintStaticFrame();
      if (!gl.isContextLost()) onReady();
      else onUnavailable();

      cleanupWebgl = () => {
        window.clearTimeout(resizeTimer);
        unobserveTheme();
        window.removeEventListener("resize", onResize);
        canvas.removeEventListener("webglcontextlost", onContextLost);
        delete document.documentElement.dataset.backdropWebgl;
        if (!gl.isContextLost()) {
          if (vao) gl.deleteVertexArray(vao);
          gl.deleteProgram(program);
        }
      };
    };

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
      idleId = ric(initWebgl, { timeout: 1200 });
    } else {
      timerId = window.setTimeout(initWebgl, 40);
    }

    return () => {
      cancelled = true;
      if (idleId && cic) cic(idleId);
      if (timerId) window.clearTimeout(timerId);
      cleanupWebgl?.();
    };
  }, [onReady, onUnavailable]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-liquid-backdrop
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full opacity-0 transition-opacity duration-500 forced-colors:hidden contrast-more:hidden"
    />
  );
});
