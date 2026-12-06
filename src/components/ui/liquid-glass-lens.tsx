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
 * Mesin optik Liquid Glass WebGL2 (100% orisinal MIT):
 * - Mode Foto (overlay transparan di atas Next/Image LCP): membiaskan tekstur foto
 *   asli secara langsung di dalam lensa cembung + bezel refraksi kuat + dispersi RGB
 *   + caustic biru-emas dinamis mengikuti kecepatan pointer & fisika pegas slosh.
 * - Mode Tanpa Foto (backdrop penuh): merender panggung cahaya tajam + 18 bokeh
 *   geometris & cincin cahaya agar lensa kaca membiaskan objek tajam secara nyata.
 */
const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uCenter;      // pixel coords (top-left origin)
uniform float uRadius;     // pixel radius
uniform vec2 uSlosh;       // pixel displacement from velocity spring
uniform vec2 uVelDir;      // normalized movement direction
uniform float uGlow;       // 0..1 velocity caustic intensity
uniform float uActive;     // 0..1 hover/drag active state
uniform vec3 uPrimary;
uniform vec3 uAccent;
uniform float uDark;
uniform float uPhotoMode;  // 1.0 = overlay over hero photo, 0.0 = full procedural backdrop
uniform float uHoverOnly;  // 1.0 = 0% terlihat saat diam, mekar hanya saat kursor/sentuhan aktif
uniform float uHasTex;     // 1.0 = hero texture loaded cleanly
uniform float uTexAspect;
uniform sampler2D uTex;

float ss(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

vec2 coverUv(vec2 uv, float viewAspect, float texAspect) {
  vec2 scale = texAspect > viewAspect
    ? vec2(viewAspect / texAspect, 1.0)
    : vec2(1.0, texAspect / viewAspect);
  return (uv - 0.5) * scale + 0.5;
}

vec3 sampleProceduralScene(vec2 uv, float t) {
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Gradien studio bertema aktif + aliran pita sutra organik (ZERO garis kotak/grid)
  float wave = sin(p.x * 2.4 + t * 0.35) * cos(p.y * 2.1 - t * 0.28);
  vec3 deepDark = mix(vec3(0.035, 0.04, 0.075), uPrimary * 0.44, 0.36 + 0.24 * wave);
  vec3 richLight = mix(uPrimary * 0.68, uAccent * 0.82, 0.45 + 0.32 * wave);
  vec3 col = mix(richLight, deepDark, uDark);

  // Dua pita cahaya sutra mengalir organik agar pembengkokan lensa terlihat jelas & mewah
  vec2 wp = p + 0.16 * vec2(sin(p.y * 3.0 + t * 0.4), cos(p.x * 2.6 - t * 0.32));
  float ribbonA = pow(0.5 + 0.5 * sin(wp.x * 3.8 + wp.y * 2.4 - t * 0.25), 3.0);
  float ribbonB = pow(0.5 + 0.5 * cos(wp.y * 3.4 - wp.x * 2.2 + t * 0.2), 3.5);
  col += mix(vec3(1.0), uAccent, 0.35) * (ribbonA * mix(0.16, 0.11, uDark));
  col += mix(vec3(0.75, 0.92, 1.0), uPrimary, 0.4) * (ribbonB * mix(0.13, 0.09, uDark));

  // Cincin optik arsitektural
  float r1 = length(p - vec2(-0.34, -0.08));
  float ring1 = smoothstep(0.009, 0.002, abs(r1 - 0.34));
  float r2 = length(p - vec2(0.32, 0.14));
  float ring2 = smoothstep(0.008, 0.002, abs(r2 - 0.26));
  col += mix(vec3(1.0), uAccent, 0.45) * (ring1 * 0.24 + ring2 * 0.2);

  // 14 partikel/bokeh cahaya tajam bergerak lambat untuk dibiaskan oleh lensa
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float speed = 0.16 + mod(fi * 0.13, 0.26);
    float px = sin(fi * 2.31 + t * speed) * aspect * 0.46;
    float py = cos(fi * 1.79 - t * (speed * 0.85)) * 0.42;
    float rad = 0.018 + mod(fi * 0.011, 0.042);
    float dist = length(p - vec2(px, py));
    float core = 1.0 - ss(rad * 0.55, rad, dist);
    float halo = exp(-dist * 10.5) * 0.28;
    vec3 orbCol = mix(
      mix(uPrimary, uAccent, mod(fi * 0.37, 1.0)),
      vec3(1.0),
      0.55
    );
    col += orbCol * (core * 0.58 + halo);
  }

  return col;
}

vec3 sampleSceneAtPx(vec2 px) {
  vec2 uv = clamp(px / uRes, vec2(0.001), vec2(0.999));
  if (uHasTex > 0.5) {
    float viewAspect = uRes.x / max(uRes.y, 1.0);
    vec2 tuv = coverUv(uv, viewAspect, uTexAspect);
    return texture(uTex, clamp(tuv, vec2(0.001), vec2(0.999))).rgb;
  }
  return sampleProceduralScene(uv, uTime);
}

void main() {
  // Mode aman foto Hero: 100% tak terlihat saat diam (0% menghalangi wajah).
  float presence = (uPhotoMode > 0.5 && uHoverOnly > 0.5)
    ? ss(0.02, 0.28, uActive)
    : 1.0;
  if (presence < 0.002) {
    outColor = vec4(0.0);
    return;
  }

  // Koordinat piksel top-left (y=0 di atas) agar sinkron dengan pointer DOM
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d = (p - uCenter) / max(uRadius, 1.0);
  float rr = length(d);

  // Di luar area lensa + halo: transparan penuh di mode foto, atau latar penuh di mode tanpa foto
  if (rr > 1.36) {
    if (uPhotoMode > 0.5) {
      outColor = vec4(0.0);
    } else {
      outColor = vec4(sampleProceduralScene(p / uRes, uTime), 1.0);
    }
    return;
  }

  float aa = 1.6 / max(uRadius, 1.0);
  float inside = 1.0 - ss(1.0 - aa, 1.0 + aa, rr);
  vec2 nd = d / max(rr, 1e-4);

  // Halo bayangan lembut di luar tepi lensa agar lensa tampak melayang secara fisik
  float haloW = mix(0.18, 0.28, uDark);
  float halo = (1.0 - ss(1.0, 1.0 + haloW, rr)) * (1.0 - inside);
  float shadowDay = halo * (0.14 + 0.16 * ss(-0.35, 1.0, d.y));
  float shadowNight = halo * halo * (0.24 + 0.14 * ss(0.5, -1.0, d.y));
  float shadowAlpha = mix(shadowDay, shadowNight, uDark);

  // Warna dasar di dalam lensa: pembiasan cembung + bezel kuat + dispersi RGB
  vec3 refracted = vec3(0.0);
  float haveRefraction = (uPhotoMode < 0.5 || uHasTex > 0.5) ? 1.0 : 0.0;

  if (inside > 0.001 && haveRefraction > 0.5) {
    float bezel = ss(0.48, 1.0, rr);
    float refractMag = mix(0.26, 0.34, uActive) * (0.34 + 0.66 * bezel * bezel);
    vec2 back = (p - uCenter) * refractMag + uSlosh * (1.0 - rr * rr);
    float disp = mix(0.07, 0.11, uActive) * (0.35 + 0.65 * bezel);

    vec3 colR = sampleSceneAtPx(p - back * (1.0 + disp));
    vec3 colG = sampleSceneAtPx(p - back);
    vec3 colB = sampleSceneAtPx(p - back * (1.0 - disp));
    refracted = vec3(colR.r, colG.g, colB.b);
  }

  // Permukaan kaca optik: kubah spekular, rim tajam, kilau arah cahaya, & caustic gerak
  float dome = 1.0 - ss(0.0, 1.0, rr);
  float glassAlpha = mix(0.07 + 0.05 * dome, 0.03 + 0.04 * dome, uDark);
  vec3 glassCol = mix(vec3(1.0), vec3(0.92, 0.96, 1.0), uDark);

  float rim = ss(0.93, 0.985, rr) * (1.0 - ss(0.985, 1.0, rr));
  float innerShade = ss(0.84, 0.96, rr) * (1.0 - ss(0.96, 1.0, rr));
  float upLight = clamp(dot(nd, normalize(vec2(0.32, -0.94))), 0.0, 1.0);
  float sheen = ss(0.80, 0.935, rr) * (1.0 - ss(0.955, 0.995, rr)) * pow(upLight, 1.35)
    + ss(0.54, 0.86, rr) * (1.0 - ss(0.88, 0.96, rr)) * pow(upLight, 2.2) * 0.32;
  float lowRim = ss(0.84, 0.97, rr) * (1.0 - ss(0.97, 1.0, rr))
    * pow(clamp(dot(nd, normalize(vec2(0.42, 0.90))), 0.0, 1.0), 2.3);

  glassAlpha += rim * 0.78 + sheen * 0.62 + lowRim * 0.28;
  glassCol = mix(glassCol, vec3(0.72, 0.76, 0.84), innerShade * 0.28);

  // Prismatic thin-film iris tipis di bibir lensa
  float ang = atan(d.y, d.x);
  float irisEdge = ss(0.89, 0.975, rr) * (1.0 - ss(0.975, 1.0, rr));
  vec3 iris = 0.5 + 0.5 * cos(6.28318 * (ang * 0.45 + uTime * 0.14 + vec3(0.0, 0.33, 0.67)));
  glassCol = mix(glassCol, iris, clamp(irisEdge * 0.42, 0.0, 1.0));

  // Caustic pelangi biru-emas menyala dinamis saat lensa digerakkan/ditarik
  float g = uGlow;
  if (g > 0.01) {
    vec2 ax = uVelDir;
    vec2 pxAxis = vec2(-ax.y, ax.x);
    float u = dot(d, pxAxis);
    float v = dot(d, ax);
    float focus = ss(0.12, 0.82, g);
    float eo = length(vec2(u / 0.54, (v - 0.60) / 0.38));
    float eh = length(vec2(u, v - 0.72)) / mix(0.08, 0.24, focus);
    float band = (1.0 - ss(0.78, 1.08, eo)) * ss(0.72, 1.15, eh) * (1.0 - ss(0.95, 1.0, rr));

    vec3 cyan = vec3(0.32, 0.88, 0.98);
    vec3 azure = vec3(0.08, 0.54, 1.0);
    vec3 gold = vec3(1.0, 0.84, 0.40);
    vec3 causticRing = mix(cyan, azure, ss(0.42, 0.78, eo));
    float ba = band * mix(0.45, 0.86, focus) * g;
    glassCol = mix(glassCol, causticRing, clamp(ba * 1.35, 0.0, 1.0));
    glassAlpha += ba * 0.72;

    float goldArc = ss(1.06, 1.12, eo) * (1.0 - ss(1.13, 1.19, eo)) * (1.0 - ss(0.96, 1.0, rr)) * g * focus;
    glassCol = mix(glassCol, gold, clamp(goldArc * 1.4, 0.0, 1.0));
    glassAlpha += goldArc * 0.38;

    float rimCaustic = rim * (0.4 + 0.6 * (1.0 - ss(0.5, 1.2, eo))) * g;
    glassCol = mix(glassCol, cyan, clamp(rimCaustic * 1.5, 0.0, 1.0));
    glassAlpha += rimCaustic * 0.32;
  }

  glassAlpha = clamp(glassAlpha, 0.0, 0.98);

  if (uPhotoMode > 0.5) {
    if (haveRefraction > 0.5) {
      // Di dalam lensa: foto terbias penuh + lapisan kaca; di luar: halo bayangan lembut
      vec3 composed = mix(refracted, glassCol, glassAlpha);
      vec3 haloColor = mix(vec3(0.02, 0.03, 0.05), vec3(0.35, 0.58, 0.95), uDark * 0.45);
      float finalA = clamp(inside + shadowAlpha * (1.0 - inside), 0.0, 1.0) * presence;
      vec3 finalRgb = (composed * inside + haloColor * shadowAlpha * (1.0 - inside)) * presence;
      outColor = vec4(finalRgb, finalA);
    } else {
      // Fallback murni optik (bila host foto pihak ketiga menolak CORS)
      vec3 haloColor = vec3(0.02, 0.03, 0.05);
      float finalA = clamp(glassAlpha * inside + shadowAlpha * (1.0 - inside), 0.0, 1.0) * presence;
      vec3 finalRgb = (glassCol * (glassAlpha * inside) + haloColor * shadowAlpha * (1.0 - inside)) * presence;
      outColor = vec4(finalRgb, finalA);
    }
  } else {
    vec3 bg = sampleProceduralScene(p / uRes, uTime);
    vec3 lensOut = mix(refracted, glassCol, glassAlpha);
    vec3 withHalo = mix(bg, mix(bg * 0.65, bg + uAccent * 0.25, uDark), shadowAlpha);
    vec3 finalRgb = mix(withHalo, lensOut, inside);
    outColor = vec4(finalRgb, 1.0);
  }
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
 * Lensa Liquid Glass WebGL2 interaktif untuk Hero (bekerja baik DENGAN foto
 * maupun TANPA foto): membengkokkan gambar asli di bawah lensa dengan dispersi
 * RGB, caustic dinamis, dan fisika pegas slosh. Diinisialisasi setelah idle
 * agar tidak menghambat LCP dan otomatis jeda saat offscreen/tab tersembunyi.
 */
export function LiquidGlassLens({
  imageUrl,
  hoverOnly = false,
  className,
}: {
  imageUrl?: string | null;
  /** Khusus Hero dengan foto: 0% terlihat & 0% GPU saat diam; mekar saat kursor/sentuhan aktif. */
  hoverOnly?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarseTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    // Pada ponsel sentuh, hindari kompilasi & render shader WebGL2 berat agar scroll 120Hz mulus.
    if (isCoarseTouch) return;
    const photoMode = Boolean(imageUrl);
    let disposed = false;
    let rafId = 0;
    let cleanupGl: (() => void) | null = null;

    const init = () => {
      if (disposed || !canvas) return;
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        powerPreference: "low-power",
        failIfMajorPerformanceCaveat: true,
      });
      if (!gl) return;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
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
      gl.bindVertexArray(vao);
      gl.useProgram(program);

      const uRes = gl.getUniformLocation(program, "uRes");
      const uTime = gl.getUniformLocation(program, "uTime");
      const uCenter = gl.getUniformLocation(program, "uCenter");
      const uRadius = gl.getUniformLocation(program, "uRadius");
      const uSlosh = gl.getUniformLocation(program, "uSlosh");
      const uVelDir = gl.getUniformLocation(program, "uVelDir");
      const uGlow = gl.getUniformLocation(program, "uGlow");
      const uActive = gl.getUniformLocation(program, "uActive");
      const uPrimary = gl.getUniformLocation(program, "uPrimary");
      const uAccent = gl.getUniformLocation(program, "uAccent");
      const uDark = gl.getUniformLocation(program, "uDark");
      const uPhotoMode = gl.getUniformLocation(program, "uPhotoMode");
      const uHoverOnly = gl.getUniformLocation(program, "uHoverOnly");
      const uHasTex = gl.getUniformLocation(program, "uHasTex");
      const uTexAspect = gl.getUniformLocation(program, "uTexAspect");
      const uTex = gl.getUniformLocation(program, "uTex");

      // Tekstur foto Hero (CORS-safe; gagal secara diam tanpa error konsol)
      const tex = gl.createTexture();
      let hasTex = 0;
      let texAspect = 1.6;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 0]),
      );
      gl.uniform1i(uTex, 0);

      if (imageUrl) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.onload = () => {
          if (disposed || !img.naturalWidth || !img.naturalHeight) return;
          try {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            hasTex = 1;
            texAspect = img.naturalWidth / img.naturalHeight;
            if (reduceMotion) renderFrame(performance.now());
          } catch {
            hasTex = 0;
          }
        };
        img.src = imageUrl;
      }

      let primary: [number, number, number] = [0.88, 0.07, 0.22];
      let accent: [number, number, number] = [0.88, 0.07, 0.22];
      let isDark = 0;

      const syncTheme = () => {
        primary = parseCssRgb("--primary", [0.88, 0.07, 0.22]);
        accent = parseCssRgb("--accent", primary);
        isDark = document.documentElement.classList.contains("dark") ? 1 : 0;
      };
      syncTheme();

      const themeObserver = new MutationObserver(() => {
        syncTheme();
        if (!rafId) renderFrame(performance.now());
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme-preset"],
      });

      const dprCap = Math.min(window.devicePixelRatio || 1, 1);
      let cssW = 1;
      let cssH = 1;

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        cssW = Math.max(1, rect.width);
        cssH = Math.max(1, rect.height);
        const w = Math.max(2, Math.floor(cssW * dprCap));
        const h = Math.max(2, Math.floor(cssH * dprCap));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
      };
      resize();

      const resizeObserver = new ResizeObserver(() => {
        resize();
        if (!rafId) renderFrame(performance.now());
      });
      resizeObserver.observe(canvas);

      // Posisi istirahat: pojok kanan-atas yang lega (tidak menutup wajah di foto)
      const restPos = () => ({
        x: photoMode ? cssW * 0.85 : cssW * 0.72,
        y: photoMode ? cssH * 0.26 : cssH * 0.42,
      });
      const restRadius = () =>
        photoMode
          ? Math.max(36, Math.min(cssW * 0.068, 56))
          : Math.max(72, Math.min(cssW * 0.14, 122));

      const initial = restPos();
      let cx = initial.x;
      let cy = initial.y;
      let vx = 0;
      let vy = 0;
      let tx = initial.x;
      let ty = initial.y;

      let rad = restRadius();
      let vRad = 0;
      let active = 0;
      let pointerActive = false;
      let pointerDown = false;
      let sloshX = 0;
      let sloshY = 0;
      let velDirX = 0.7;
      let velDirY = -0.7;
      let glow = 0.22;

      const host = canvas.closest("[data-site-hero]") ?? canvas.parentElement ?? canvas;

      const wakeLoop = () => {
        if (disposed || !visible || document.hidden || reduceMotion || rafId) return;
        lastTs = performance.now();
        rafId = requestAnimationFrame(loop);
      };

      const updatePointer = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nextX = Math.max(0, Math.min(rect.width, clientX - rect.left));
        const nextY = Math.max(0, Math.min(rect.height, clientY - rect.top));
        // Saat bangun dari diam di mode hoverOnly, mulai tepat di titik kursor/jari
        if (hoverOnly && active < 0.02) {
          cx = nextX;
          cy = nextY;
          vx = 0;
          vy = 0;
        }
        tx = nextX;
        ty = nextY;
        pointerActive = true;
        wakeLoop();
      };

      const onPointerMove = (e: Event) => {
        const pe = e as PointerEvent;
        updatePointer(pe.clientX, pe.clientY);
      };
      const onPointerDown = (e: Event) => {
        const pe = e as PointerEvent;
        pointerDown = true;
        updatePointer(pe.clientX, pe.clientY);
      };
      const onPointerUp = (e: Event) => {
        const pe = e as PointerEvent;
        pointerDown = false;
        // Pada layar sentuh tidak selalu memicu pointerleave; kembalikan lensa
        // ke posisi istirahat setelah lepas sentuh agar tidak nyangkut.
        if (pe.pointerType === "touch") {
          pointerActive = false;
        }
      };
      const onPointerLeave = () => {
        pointerActive = false;
        pointerDown = false;
      };

      host.addEventListener("pointermove", onPointerMove, { passive: true });
      host.addEventListener("pointerdown", onPointerDown, { passive: true });
      window.addEventListener("pointerup", onPointerUp, { passive: true });
      window.addEventListener("pointercancel", onPointerLeave, { passive: true });
      host.addEventListener("pointerleave", onPointerLeave, { passive: true });

      const shouldRunIdle = () =>
        pointerActive || active >= 0.01 || Math.hypot(vx, vy) > 1.5 || Math.abs(vRad) > 0.5;

      let visible = true;
      const io = new IntersectionObserver(
        (entries) => {
          visible = entries[0]?.isIntersecting ?? true;
          if (visible && !document.hidden && !reduceMotion && !rafId && shouldRunIdle()) {
            lastTs = performance.now();
            rafId = requestAnimationFrame(loop);
          }
        },
        { threshold: 0.02 },
      );
      io.observe(canvas);

      const onVisibility = () => {
        if (!document.hidden && visible && !reduceMotion && !rafId && shouldRunIdle()) {
          lastTs = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      };
      document.addEventListener("visibilitychange", onVisibility);

      const startTs = performance.now();
      let lastTs = startTs;

      const renderFrame = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        const elapsed = (now - startTs) / 1000;

        if (!pointerActive) {
          const rest = restPos();
          tx = rest.x;
          ty = rest.y;
        }

        // Pegas harmonik teredam untuk gerak cair alami
        const stiffness = pointerActive ? 145 : 42;
        const damping = pointerActive ? 16 : 10;
        const ax = (tx - cx) * stiffness - vx * damping;
        const ay = (ty - cy) * stiffness - vy * damping;
        vx += ax * dt;
        vy += ay * dt;
        cx += vx * dt;
        cy += vy * dt;

        // Pegas radius: membesar jadi kaca pembesar optik saat disentuh/di-hover
        const baseR = restRadius();
        const targetR = pointerDown
          ? Math.max(baseR * 1.9, Math.min(cssW * 0.145, 118))
          : pointerActive
            ? Math.max(baseR * 1.65, Math.min(cssW * 0.125, 100))
            : baseR;
        const aRad = (targetR - rad) * 160 - vRad * 17;
        vRad += aRad * dt;
        rad = Math.max(24, rad + vRad * dt);

        active += ((pointerActive ? 1 : 0) - active) * Math.min(1, dt * 8);

        // Slosh optik & arah caustic mengikuti kecepatan gerak nyata
        const speed = Math.hypot(vx, vy);
        if (speed > 18) {
          const inv = 1 / speed;
          const kDir = Math.min(1, dt * 10);
          velDirX += (vx * inv - velDirX) * kDir;
          velDirY += (vy * inv - velDirY) * kDir;
          const dLen = Math.hypot(velDirX, velDirY) || 1;
          velDirX /= dLen;
          velDirY /= dLen;
        }
        const targetSloshX = Math.max(-28, Math.min(28, vx * 0.042));
        const targetSloshY = Math.max(-28, Math.min(28, vy * 0.042));
        sloshX += (targetSloshX - sloshX) * Math.min(1, dt * 12);
        sloshY += (targetSloshY - sloshY) * Math.min(1, dt * 12);

        const targetGlow = Math.min(
          1,
          (pointerActive ? 0.32 : 0.18) + (speed / 580) * 0.85 + (pointerDown ? 0.25 : 0),
        );
        glow += (targetGlow - glow) * Math.min(1, dt * 7);

        const scaleX = canvas.width / Math.max(cssW, 1);
        const scaleY = canvas.height / Math.max(cssH, 1);

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, elapsed);
        gl.uniform2f(uCenter, cx * scaleX, cy * scaleY);
        gl.uniform1f(uRadius, rad * scaleX);
        gl.uniform2f(uSlosh, sloshX * scaleX, sloshY * scaleY);
        gl.uniform2f(uVelDir, velDirX, velDirY);
        gl.uniform1f(uGlow, glow);
        gl.uniform1f(uActive, active);
        gl.uniform3f(uPrimary, primary[0], primary[1], primary[2]);
        gl.uniform3f(uAccent, accent[0], accent[1], accent[2]);
        gl.uniform1f(uDark, isDark);
        gl.uniform1f(uPhotoMode, photoMode ? 1 : 0);
        gl.uniform1f(uHoverOnly, hoverOnly ? 1 : 0);
        gl.uniform1f(uHasTex, hasTex);
        gl.uniform1f(uTexAspect, texAspect);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      const loop = (now: number) => {
        rafId = 0;
        if (disposed || !visible || document.hidden) return;
        renderFrame(now);
        // Hentikan loop GPU 100% saat pointer diam & pegas sudah kembali ke titik istirahat
        const settled =
          !pointerActive &&
          active < 0.01 &&
          Math.hypot(vx, vy) < 1.5 &&
          Math.hypot(tx - cx, ty - cy) < 1.0 &&
          Math.abs(vRad) < 0.5;
        if (settled) {
          if (photoMode && hoverOnly) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
          }
          return;
        }
        rafId = requestAnimationFrame(loop);
      };

      if (!(photoMode && hoverOnly)) {
        // Render 1 frame kristal statis (0% GPU saat diam); rAF aktif hanya saat pointer berinteraksi.
        renderFrame(startTs);
      }

      cleanupGl = () => {
        if (rafId) cancelAnimationFrame(rafId);
        io.disconnect();
        resizeObserver.disconnect();
        themeObserver.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        host.removeEventListener("pointermove", onPointerMove);
        host.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerLeave);
        host.removeEventListener("pointerleave", onPointerLeave);
        gl.deleteTexture(tex);
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      };
    };

    const idleWindow = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId = 0;
    let timeoutId = 0;
    if (typeof idleWindow.requestIdleCallback === "function") {
      idleId = idleWindow.requestIdleCallback(init, { timeout: 500 });
    } else {
      timeoutId = window.setTimeout(init, 120);
    }

    return () => {
      disposed = true;
      if (idleId && idleWindow.cancelIdleCallback) idleWindow.cancelIdleCallback(idleId);
      if (timeoutId) window.clearTimeout(timeoutId);
      cleanupGl?.();
    };
  }, [hoverOnly, imageUrl]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
    />
  );
}
