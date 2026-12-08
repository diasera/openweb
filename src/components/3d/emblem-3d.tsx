"use client";

import { useCallback, type ReactNode } from "react";
import {
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  TorusGeometry,
} from "three";
import { attachOrbitPointer } from "./orbit-input";
import {
  SpatialCanvas,
  type SpatialSceneContext,
  type SpatialSceneController,
} from "./spatial-canvas";
import { addStudioLights, createOpticalGlassMaterial } from "./studio-env";
import { paletteToThreeColors, rgbToCss, type ThemePalette3D } from "./theme-bridge";

const COIN_TEX_SIZE = 512;

function getBrandInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "RB";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

function paintEmblemFace(
  canvas: HTMLCanvasElement,
  siteName: string,
  palette: ThemePalette3D,
  logoImg: HTMLImageElement | null,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const s = COIN_TEX_SIZE;
  const half = s / 2;
  ctx.clearRect(0, 0, s, s);

  // Latar piringan kaca bening-satin mengikuti tema
  const bg = ctx.createRadialGradient(half * 0.72, half * 0.6, 20, half, half, half);
  if (palette.dark) {
    bg.addColorStop(0, "rgba(38, 48, 72, 0.96)");
    bg.addColorStop(0.65, "rgba(18, 24, 40, 0.98)");
    bg.addColorStop(1, "rgba(10, 14, 24, 1)");
  } else {
    bg.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    bg.addColorStop(0.7, "rgba(241, 246, 253, 0.98)");
    bg.addColorStop(1, "rgba(226, 236, 248, 1)");
  }
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  // Halo tipis warna primer di sekeliling koin
  const halo = ctx.createRadialGradient(half, half, half * 0.58, half, half, half);
  halo.addColorStop(0, "rgba(0,0,0,0)");
  halo.addColorStop(0.84, rgbToCss(palette.primary, palette.dark ? 0.25 : 0.14));
  halo.addColorStop(1, rgbToCss(palette.glowA, palette.dark ? 0.35 : 0.22));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  if (logoImg && logoImg.naturalWidth > 0) {
    const pad = 68;
    const avail = s - pad * 2;
    const scale = Math.min(avail / logoImg.naturalWidth, avail / logoImg.naturalHeight);
    const dw = logoImg.naturalWidth * scale;
    const dh = logoImg.naturalHeight * scale;
    ctx.drawImage(logoImg, half - dw / 2, half - dh / 2, dw, dh);
  } else {
    ctx.fillStyle = palette.dark ? "#ffffff" : rgbToCss(palette.primary, 1);
    ctx.font = '800 176px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getBrandInitials(siteName), half, half + 10);
  }

  // Garis tepi optik melingkar
  ctx.beginPath();
  ctx.arc(half, half, half - 10, 0, Math.PI * 2);
  ctx.strokeStyle = palette.dark
    ? "rgba(255,255,255,0.28)"
    : "rgba(15,23,42,0.12)";
  ctx.lineWidth = 4;
  ctx.stroke();
}

/**
 * Medali Kaca 3D Komunitas untuk banner identitas `/profil` (Pillar 4):
 * Koin kaca kristal ber-bevel + cincin orbit Fresnel yang memegang logo asli
 * komunitas dan dapat diputar bebas 360° dengan sentuhan/kursor.
 */
export function Emblem3D({
  siteName,
  logoUrl,
  fallback,
  className,
}: {
  siteName: string;
  logoUrl: string | null;
  fallback?: ReactNode;
  className?: string;
}) {
  const setup = useCallback(
    (ctx: SpatialSceneContext): SpatialSceneController => {
      const { scene, canvas, palette, renderer, requestPaint } = ctx;
      const lights = addStudioLights(scene, palette);
      const rig = new Group();
      scene.add(rig);

      const coinGroup = new Group();
      rig.add(coinGroup);

      // Badan koin kaca bening
      const discGeo = new CylinderGeometry(1.1, 1.1, 0.14, 64);
      const discMat = new MeshPhysicalMaterial({
        color: new Color(0xffffff),
        roughness: 0.06,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        iridescence: 0.9,
        iridescenceIOR: 1.36,
        transparent: true,
        opacity: 0.78,
        envMapIntensity: 2.1,
      });
      const discMesh = new Mesh(discGeo, discMat);
      discMesh.rotation.x = Math.PI / 2;
      coinGroup.add(discMesh);

      // Bevel tepi kaca melingkar
      const rimGeo = new TorusGeometry(1.11, 0.065, 24, 84);
      const rimMat = createOpticalGlassMaterial(palette, {
        opacity: 0.62,
        roughness: 0.04,
        iridescence: 1.0,
        envMapIntensity: 2.3,
      });
      const rimMesh = new Mesh(rimGeo, rimMat);
      coinGroup.add(rimMesh);

      // Cincin orbit kaca miring elegan
      const orbitGeo = new TorusGeometry(1.48, 0.028, 18, 96);
      const orbitMat = createOpticalGlassMaterial(palette, {
        opacity: 0.52,
        roughness: 0.05,
        iridescence: 0.95,
        envMapIntensity: 2.1,
      });
      const orbitRing = new Mesh(orbitGeo, orbitMat);
      orbitRing.rotation.set(1.14, 0.42, 0.1);
      rig.add(orbitRing);

      // Tekstur logo depan & belakang koin
      const faceCanvas = document.createElement("canvas");
      faceCanvas.width = COIN_TEX_SIZE;
      faceCanvas.height = COIN_TEX_SIZE;
      let logoImg: HTMLImageElement | null = null;
      let currentPalette = palette;
      paintEmblemFace(faceCanvas, siteName, palette, null);

      const tex = new CanvasTexture(faceCanvas);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

      const faceGeo = new CircleGeometry(1.03, 64);
      const faceMat = new MeshStandardMaterial({
        map: tex,
        roughness: 0.18,
        metalness: 0.06,
        envMapIntensity: 0.9,
      });

      const frontFace = new Mesh(faceGeo, faceMat);
      frontFace.position.z = 0.074;
      coinGroup.add(frontFace);

      const backFace = new Mesh(faceGeo.clone(), faceMat);
      backFace.position.z = -0.074;
      backFace.rotation.y = Math.PI;
      coinGroup.add(backFace);

      const syncTheme = (next: ThemePalette3D) => {
        currentPalette = next;
        lights.syncTheme(next);
        const c = paletteToThreeColors(next);
        const white = new Color(0xffffff);
        rimMat.color.copy(c.glowA).lerp(white, 0.5);
        orbitMat.color.copy(c.accent).lerp(white, 0.48);
        paintEmblemFace(faceCanvas, siteName, next, logoImg);
        tex.needsUpdate = true;
      };
      syncTheme(palette);

      let alive = true;
      if (logoUrl) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.decoding = "async";
        img.onload = () => {
          if (!alive) return;
          logoImg = img;
          paintEmblemFace(faceCanvas, siteName, currentPalette, logoImg);
          tex.needsUpdate = true;
          requestPaint();
        };
        img.src = logoUrl;
      }

      const orbit = attachOrbitPointer(canvas, {
        initialRotX: 0.08,
        initialRotY: -0.22,
        idleSpinY: 0.34,
        friction: 3.4,
        pitchReturn: 2.0,
        maxPitch: 0.52,
        lockVertical: true,
        onInteract: requestPaint,
      });

      return {
        onThemeChange: syncTheme,
        onFrame: (dt, elapsed) => {
          const st = orbit.step(dt);
          coinGroup.rotation.x = st.rotX;
          coinGroup.rotation.y = st.rotY;
          coinGroup.position.y = Math.sin(elapsed * 1.45) * 0.055;
          orbitRing.rotation.z = 0.1 + elapsed * 0.42;
          orbitRing.rotation.y = 0.42 + st.rotY * 0.25;
        },
        dispose: () => {
          alive = false;
          orbit.dispose();
        },
      };
    },
    [logoUrl, siteName],
  );

  return (
    <SpatialCanvas
      setup={setup}
      fov={34}
      cameraPosition={[0, 0, 4.9]}
      fpsCap={30}
      role="img"
      ariaLabel={`Medali kaca 3D ${siteName}. Geser horizontal untuk memutar.`}
      fallback={fallback}
      canvasClassName="cursor-grab active:cursor-grabbing touch-pan-y"
      className={className}
    />
  );
}
