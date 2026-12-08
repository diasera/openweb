"use client";

import { useCallback } from "react";
import {
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshPhysicalMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { clamp, damp } from "./math";
import {
  SpatialCanvas,
  type SpatialSceneContext,
  type SpatialSceneController,
} from "./spatial-canvas";
import { addStudioLights, createOpticalGlassMaterial } from "./studio-env";
import { paletteToThreeColors, type ThemePalette3D } from "./theme-bridge";

/**
 * Panggung Patung Kaca Optik 3D untuk Hero mode tanpa foto (Pillar 5):
 * Menggantikan shader lensa 2D lama dengan komposisi 3D arsitektural — bola
 * lensa kristal, dua cincin kaca spekular yang berputar berlawanan arah, dan
 * 8 butir embun optik mengorbit lembut di ruang Z.
 * (Hero BERFOTO tidak pernah memuat komponen ini sehingga foto tetap 100% bersih.)
 */
export function HeroGlassStage3D({ className }: { className?: string }) {
  const setup = useCallback((ctx: SpatialSceneContext): SpatialSceneController => {
    const { scene, camera, canvas, palette, isCoarseTouch } = ctx;
    const lights = addStudioLights(scene, palette);
    const assembly = new Group();
    scene.add(assembly);

    // Inti prisma kaca lembut di dalam lensa
    const coreGeo = new IcosahedronGeometry(0.62, 1);
    const coreMat = new MeshPhysicalMaterial({
      color: new Color(0xffffff),
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      iridescence: 0.9,
      iridescenceIOR: 1.38,
      transparent: true,
      opacity: 0.72,
    });
    const coreMesh = new Mesh(coreGeo, coreMat);
    assembly.add(coreMesh);

    // Cangkang lensa kaca bening membungkus inti
    const shellGeo = new SphereGeometry(1.12, 48, 48);
    const shellMat = createOpticalGlassMaterial(palette, {
      opacity: 0.34,
      roughness: 0.04,
      iridescence: 0.72,
      envMapIntensity: 2.1,
    });
    const shellMesh = new Mesh(shellGeo, shellMat);
    assembly.add(shellMesh);

    // Dua cincin orbit kaca tipis miring
    const ringOuterGeo = new TorusGeometry(1.66, 0.055, 24, 96);
    const ringOuterMat = createOpticalGlassMaterial(palette, {
      opacity: 0.56,
      roughness: 0.05,
      iridescence: 0.95,
      envMapIntensity: 2.2,
    });
    const ringOuter = new Mesh(ringOuterGeo, ringOuterMat);
    ringOuter.rotation.set(1.08, 0.32, 0.15);
    assembly.add(ringOuter);

    const ringInnerGeo = new TorusGeometry(1.36, 0.036, 20, 84);
    const ringInnerMat = createOpticalGlassMaterial(palette, {
      opacity: 0.44,
      roughness: 0.06,
      iridescence: 0.8,
      envMapIntensity: 1.9,
    });
    const ringInner = new Mesh(ringInnerGeo, ringInnerMat);
    ringInner.rotation.set(-0.78, 0.92, 0.35);
    assembly.add(ringInner);

    // 8 tetesan kaca mikro di orbit berbeda
    const beadGeo = new SphereGeometry(0.085, 20, 20);
    const beadMat = createOpticalGlassMaterial(palette, {
      opacity: 0.62,
      roughness: 0.04,
      iridescence: 1.0,
      envMapIntensity: 2.3,
    });
    const beads: Array<{ mesh: Mesh; radius: number; speed: number; phase: number; yAmp: number }> = [];
    for (let i = 0; i < 8; i += 1) {
      const mesh = new Mesh(beadGeo, beadMat);
      const scale = 0.65 + (i % 3) * 0.34;
      mesh.scale.setScalar(scale);
      assembly.add(mesh);
      beads.push({
        mesh,
        radius: 1.55 + (i % 4) * 0.28,
        speed: (i % 2 === 0 ? 1 : -1) * (0.24 + i * 0.04),
        phase: (i / 8) * Math.PI * 2,
        yAmp: 0.42 + (i % 3) * 0.18,
      });
    }

    const syncTheme = (next: ThemePalette3D) => {
      lights.syncTheme(next);
      const c = paletteToThreeColors(next);
      const white = new Color(0xffffff);
      coreMat.color.copy(c.primary).lerp(c.accent, 0.45).lerp(white, 0.22);
      shellMat.color.copy(c.glowA).lerp(white, 0.65);
      ringOuterMat.color.copy(c.glowB).lerp(white, 0.55);
      ringInnerMat.color.copy(c.accent).lerp(white, 0.6);
      beadMat.color.copy(white);
    };
    syncTheme(palette);

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const host = canvas.closest("[data-site-hero]") ?? canvas.parentElement ?? canvas;
    let hostRect: DOMRect | null = null;
    const refreshRect = () => {
      hostRect = host.getBoundingClientRect();
    };
    const onMove = (event: Event) => {
      if (isCoarseTouch) return;
      const pe = event as PointerEvent;
      const rect = hostRect ?? (hostRect = host.getBoundingClientRect());
      if (rect.width <= 0 || rect.height <= 0) return;
      targetX = clamp(((pe.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      targetY = clamp(((pe.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
    };
    const invalidateRect = () => {
      hostRect = null;
    };

    host.addEventListener("pointerenter", refreshRect, { passive: true });
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave, { passive: true });
    window.addEventListener("scroll", invalidateRect, { passive: true });

    let baseX = 1.45;
    let baseY = 0.15;

    return {
      onResize: (w, h) => {
        hostRect = null;
        const aspect = w / Math.max(1, h);
        const wide = aspect > 1.35;
        baseX = wide ? 1.55 : 0.65;
        baseY = wide ? 0.12 : 0.35;
        assembly.scale.setScalar(wide ? 1.05 : 0.84);
      },
      onThemeChange: syncTheme,
      onFrame: (dt, elapsed) => {
        curX = damp(curX, targetX, 5.2, dt);
        curY = damp(curY, targetY, 5.2, dt);

        assembly.position.x = baseX + curX * 0.38;
        assembly.position.y = baseY - curY * 0.26 + Math.sin(elapsed * 0.85) * 0.08;
        assembly.rotation.y = curX * 0.42 + elapsed * 0.16;
        assembly.rotation.x = curY * 0.24 + Math.sin(elapsed * 0.42) * 0.08;

        coreMesh.rotation.x = elapsed * 0.35;
        coreMesh.rotation.y = -elapsed * 0.42;
        ringOuter.rotation.z = 0.15 + elapsed * 0.28;
        ringInner.rotation.z = 0.35 - elapsed * 0.34;

        for (const b of beads) {
          const a = b.phase + elapsed * b.speed;
          b.mesh.position.set(
            Math.cos(a) * b.radius,
            Math.sin(a * 1.4) * b.yAmp,
            Math.sin(a) * b.radius * 0.75,
          );
        }

        camera.lookAt(baseX * 0.35, 0, 0);
      },
      dispose: () => {
        host.removeEventListener("pointerenter", refreshRect);
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        window.removeEventListener("scroll", invalidateRect);
      },
    };
  }, []);

  return (
    <SpatialCanvas
      setup={setup}
      fov={38}
      cameraPosition={[0, 0, 6.2]}
      fpsCap={30}
      ariaHidden
      className={className}
    />
  );
}
