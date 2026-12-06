"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils/cn";

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

/**
 * Shader kaca cair optik (100% original MIT):
 * - Membiaskan latar belakang aurora + grid halus memakai medan jarak lensa oval.
 * - Dispersi kromatik RGB tipis + thin-film Fresnel iridescence di tepi lensa.
 * - Menyesuaikan warna tema aktif (--primary, --accent) & kalibrasi Day/Night.
 */
const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform vec2 uVelocity;
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform float uDark;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 sampleBackdrop(vec2 uv, float t) {
  // Gradien ruang harmonis dengan warna tema aktif
  vec2 p = uv - 0.5;
  float wave1 = sin(p.x * 3.2 + t * 0.45) * cos(p.y * 2.6 - t * 0.35);
  float wave2 = cos((p.x - p.y) * 2.8 + t * 0.28);

  vec3 baseDark = mix(vec3(0.05, 0.06, 0.09), uPrimary * 0.42, 0.42 + 0.24 * wave1);
  vec3 baseLight = mix(uPrimary * 0.85, uAccent * 0.92, 0.5 + 0.3 * wave1);
  vec3 col = mix(baseLight, baseDark, uDark);

  vec3 bloom = mix(uAccent, uPrimary, 0.5 + 0.5 * wave2);
  float orbA = exp(-dot(p - vec2(-0.28 + 0.06 * sin(t * 0.4), -0.14 + 0.05 * cos(t * 0.35)), p - vec2(-0.28 + 0.06 * sin(t * 0.4), -0.14 + 0.05 * cos(t * 0.35))) * 5.2);
  float orbB = exp(-dot(p - vec2(0.30 - 0.05 * cos(t * 0.33), 0.16 + 0.06 * sin(t * 0.42)), p - vec2(0.30 - 0.05 * cos(t * 0.33), 0.16 + 0.06 * sin(t * 0.42))) * 4.8);
  col += bloom * orbA * mix(0.32, 0.45, uDark);
  col += uPrimary * orbB * mix(0.28, 0.42, uDark);

  // Kisi spasial 6% halus agar refraksi lensa terbaca nyata
  vec2 gridUv = uv * vec2(uRes.x / 36.0, uRes.y / 36.0);
  vec2 gv = abs(fract(gridUv - 0.5) - 0.5) / max(fwidth(gridUv), vec2(0.001));
  float line = 1.0 - min(min(gv.x, gv.y), 1.0);
  col += vec3(1.0) * line * mix(0.07, 0.055, uDark);

  return col;
}

vec3 thinFilm(float cosTheta) {
  float phase = 6.28318 * (1.35 * (1.0 - cosTheta) + 0.15);
  return 0.5 + 0.5 * cos(phase + vec3(0.0, 2.094, 4.188));
}

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

  // Pusat lensa mengikuti pointer secara halus (slosh)
  vec2 center = vec2(uPointer.x * 0.24 * aspect, -uPointer.y * 0.16);
  vec2 lp = p - center;

  // Distorsi slosh ringan dari kecepatan gerak pointer
  lp.x += uVelocity.x * 0.018 * (0.4 - lp.y);
  lp.y -= uVelocity.y * 0.018 * (0.4 - lp.x);

  vec2 boxHalf = vec2(min(aspect * 0.24, 0.44), 0.22);
  float radius = min(boxHalf.x, boxHalf.y) * 0.92;
  float d = sdRoundBox(lp, boxHalf, radius);

  vec3 bg = sampleBackdrop(vUv, uTime);

  // Mask halus untuk tepi lensa
  float aa = 2.0 / max(uRes.y, 1.0);
  float inside = 1.0 - smoothstep(-aa, aa, d);

  if (inside <= 0.001) {
    // Caustic glow lembut di sekitar luar tepi lensa
    float caustic = exp(-max(d, 0.0) * 14.0) * mix(0.22, 0.28, uDark);
    vec3 rimGlow = mix(uAccent, vec3(1.0), 0.55) * caustic;
    outColor = vec4(bg + rimGlow, 1.0);
    return;
  }

  // Normal optik permukaan cembung di dalam lensa
  float rimDepth = clamp(-d / 0.14, 0.0, 1.0);
  float dome = sqrt(max(0.0, 1.0 - pow(1.0 - rimDepth, 2.2)));
  vec2 eps = vec2(0.0025, 0.0);
  vec2 grad = normalize(vec2(
    sdRoundBox(lp + eps.xy, boxHalf, radius) - sdRoundBox(lp - eps.xy, boxHalf, radius),
    sdRoundBox(lp + eps.yx, boxHalf, radius) - sdRoundBox(lp - eps.yx, boxHalf, radius)
  ) + vec2(1e-5));

  float edgeBend = (1.0 - dome) * 0.068;
  vec2 refractDir = grad * edgeBend;

  // Dispersi kromatik RGB di zona lengkung lensa
  vec2 uvR = clamp(vUv - refractDir * 1.12, 0.0, 1.0);
  vec2 uvG = clamp(vUv - refractDir * 1.00, 0.0, 1.0);
  vec2 uvB = clamp(vUv - refractDir * 0.88, 0.0, 1.0);

  vec3 refracted = vec3(
    sampleBackdrop(uvR, uTime).r,
    sampleBackdrop(uvG, uTime).g,
    sampleBackdrop(uvB, uTime).b
  );

  // Fresnel + thin-film iridescence + highlight spekular arah atas-kiri
  float fresnel = pow(clamp(1.0 - dome, 0.0, 1.0), 2.4);
  vec3 irid = thinFilm(dome);
  vec2 lightDir = normalize(vec2(-0.55, -0.78));
  float spec = pow(max(0.0, dot(normalize(grad), lightDir)), 5.0) * fresnel;
  float topRim = smoothstep(0.03, 0.0, abs(d + 0.008)) * smoothstep(0.3, -0.25, lp.y);

  vec3 glassCol = refracted;
  glassCol = mix(glassCol, glassCol + irid * 0.34, fresnel * mix(0.45, 0.62, uDark));
  glassCol += vec3(1.0) * (spec * mix(0.55, 0.42, uDark) + topRim * mix(0.42, 0.28, uDark));
  glassCol += vec3(1.0) * mix(0.07, 0.035, uDark);

  vec3 finalCol = mix(bg, glassCol, inside);
  outColor = vec4(finalCol, 1.0);
}
`;

function parseCssRgb(name: string, fallback: [number, number, number]): [number, number, number] {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return [parts[0]! / 255, parts[1]! / 255, parts[2]! / 255];
  }
  return fallback;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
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
 * Permukaan WebGL2 Liquid Glass interaktif untuk Hero tanpa foto.
 * - Diinisialisasi setelah idle agar tidak menghambat LCP.
 * - Pause otomatis saat offscreen / tab tersembunyi.
 * - Fallback mulus (transparan di atas aurora CSS) bila reduced-motion atau tanpa WebGL2.
 */
export function LiquidGlassLens({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.matchMedia("(prefers-reduced-transparency: reduce)").matches
    ) {
      return;
    }

    let disposed = false;
    let rafId = 0;
    let visible = true;
    let cleanupListeners: (() => void) | null = null;

    const start = () => {
      if (disposed) return;
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
      });
      if (!gl) return;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      const program = gl.createProgram();
      if (!program) return;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return;
      }

      const uRes = gl.getUniformLocation(program, "uRes");
      const uTime = gl.getUniformLocation(program, "uTime");
      const uPointer = gl.getUniformLocation(program, "uPointer");
      const uVelocity = gl.getUniformLocation(program, "uVelocity");
      const uPrimary = gl.getUniformLocation(program, "uPrimary");
      const uAccent = gl.getUniformLocation(program, "uAccent");
      const uDark = gl.getUniformLocation(program, "uDark");

      let primary = parseCssRgb("--primary", [0.9, 0.0, 0.14]);
      let accent = parseCssRgb("--accent", [1.0, 0.23, 0.36]);
      let isDark = document.documentElement.classList.contains("dark") ? 1 : 0;

      const syncTheme = () => {
        primary = parseCssRgb("--primary", [0.9, 0.0, 0.14]);
        accent = parseCssRgb("--accent", [1.0, 0.23, 0.36]);
        isDark = document.documentElement.classList.contains("dark") ? 1 : 0;
      };

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
      };
      resize();

      const target = { x: 0, y: 0 };
      const current = { x: 0, y: 0 };
      const velocity = { x: 0, y: 0 };

      const host = canvas.parentElement;
      const onPointerMove = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        target.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        target.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      };
      const onPointerLeave = () => {
        target.x = 0;
        target.y = 0;
      };

      host?.addEventListener("pointermove", onPointerMove, { passive: true });
      host?.addEventListener("pointerleave", onPointerLeave, { passive: true });

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);

      const themeObserver = new MutationObserver(syncTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme-preset", "style"],
      });

      const io = new IntersectionObserver(
        (entries) => {
          visible = Boolean(entries[0]?.isIntersecting);
          if (visible && !document.hidden && !rafId) {
            rafId = requestAnimationFrame(render);
          }
        },
        { threshold: 0.01 },
      );
      io.observe(canvas);

      const onVisibility = () => {
        if (!document.hidden && visible && !rafId) {
          rafId = requestAnimationFrame(render);
        }
      };
      document.addEventListener("visibilitychange", onVisibility);

      const onContextLost = (event: Event) => {
        event.preventDefault();
        cancelAnimationFrame(rafId);
        rafId = 0;
      };
      canvas.addEventListener("webglcontextlost", onContextLost);

      const startMs = performance.now();
      const render = (now: number) => {
        rafId = 0;
        if (disposed || !visible || document.hidden) return;

        const nextX = current.x + (target.x - current.x) * 0.08;
        const nextY = current.y + (target.y - current.y) * 0.08;
        velocity.x = (nextX - current.x) * 18;
        velocity.y = (nextY - current.y) * 18;
        current.x = nextX;
        current.y = nextY;

        gl.useProgram(program);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, (now - startMs) * 0.001);
        gl.uniform2f(uPointer, current.x, current.y);
        gl.uniform2f(uVelocity, velocity.x, velocity.y);
        gl.uniform3f(uPrimary, primary[0], primary[1], primary[2]);
        gl.uniform3f(uAccent, accent[0], accent[1], accent[2]);
        gl.uniform1f(uDark, isDark);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        rafId = requestAnimationFrame(render);
      };

      canvas.style.opacity = "1";
      rafId = requestAnimationFrame(render);

      cleanupListeners = () => {
        cancelAnimationFrame(rafId);
        rafId = 0;
        host?.removeEventListener("pointermove", onPointerMove);
        host?.removeEventListener("pointerleave", onPointerLeave);
        document.removeEventListener("visibilitychange", onVisibility);
        canvas.removeEventListener("webglcontextlost", onContextLost);
        resizeObserver.disconnect();
        themeObserver.disconnect();
        io.disconnect();
        gl.deleteProgram(program);
      };
    };

    const idleId =
      typeof window.requestIdleCallback === "function"
        ? window.requestIdleCallback(start, { timeout: 400 })
        : window.setTimeout(start, 120);

    return () => {
      disposed = true;
      if (typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId as number);
      } else {
        window.clearTimeout(idleId as number);
      }
      cleanupListeners?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 size-full opacity-0 transition-opacity duration-500 motion-reduce:hidden",
        className,
      )}
    />
  );
}
