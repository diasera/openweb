"use client";

import { useCallback } from "react";
import {
  Color,
  Group,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  TorusKnotGeometry,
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
 * Lapisan pahatan kaca optik 3D arsitektural di balik UI (Pillar 1):
 * - Tiga bentuk kaca bening organik (cincin torus, lensa meniskus + cincin halo,
 *   dan pita kaca melengkung di kedalaman Z) tanpa garis kotak/grid sedikit pun.
 * - Kamera bereaksi halus dengan inersia terhadap scroll halaman (paralaks 3D),
 *   kursor desktop, serta kemiringan perangkat seluler.
 * - Opasitas dikalibrasi ketat agar kontras teks WCAG 2.2 AA (>= 5.5:1 Terang,
 *   >= 8:1 Gelap) selalu terjaga.
 */
export function BackdropSculptures3D() {
  const setup = useCallback((ctx: SpatialSceneContext): SpatialSceneController => {
    const { scene, camera, palette, isCoarseTouch } = ctx;
    const lights = addStudioLights(scene, palette);
    const root = new Group();
    scene.add(root);

    // 1. Cincin kaca optik arsitektural (kanan atas)
    const torusGeo = new TorusGeometry(1.52, 0.24, 28, 84);
    const torusMat = createOpticalGlassMaterial(palette, {
      opacity: palette.dark ? 0.28 : 0.2,
      roughness: 0.07,
      iridescence: 0.65,
    });
    const torusMesh = new Mesh(torusGeo, torusMat);
    torusMesh.position.set(2.9, 1.55, -1.2);
    torusMesh.rotation.set(0.55, -0.45, 0.28);
    root.add(torusMesh);

    // 2. Lensa kaca meniskus melayang + cincin halo tipis (kiri bawah)
    const lensGroup = new Group();
    lensGroup.position.set(-3.05, -1.45, -1.65);

    const lensGeo = new SphereGeometry(1.15, 40, 40);
    const lensMat = createOpticalGlassMaterial(palette, {
      opacity: palette.dark ? 0.26 : 0.18,
      roughness: 0.06,
      iridescence: 0.55,
    });
    const lensMesh = new Mesh(lensGeo, lensMat);
    lensMesh.scale.set(1.08, 0.94, 0.52);
    lensGroup.add(lensMesh);

    const haloGeo = new TorusGeometry(1.48, 0.045, 18, 72);
    const haloMat = createOpticalGlassMaterial(palette, {
      opacity: palette.dark ? 0.36 : 0.24,
      roughness: 0.05,
      iridescence: 0.85,
    });
    const haloMesh = new Mesh(haloGeo, haloMat);
    haloMesh.rotation.set(1.18, 0.35, 0.2);
    lensGroup.add(haloMesh);
    root.add(lensGroup);

    // 3. Pita kaca organik melengkung di latar belakang jauh (kedalaman Z)
    const ribbonGeo = new TorusKnotGeometry(1.02, 0.16, 120, 22, 2, 3);
    const ribbonMat = createOpticalGlassMaterial(palette, {
      opacity: palette.dark ? 0.2 : 0.14,
      roughness: 0.1,
      iridescence: 0.5,
    });
    const ribbonMesh = new Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.position.set(0.45, -1.85, -3.6);
    ribbonMesh.rotation.set(-0.35, 0.6, 0.2);
    root.add(ribbonMesh);

    const syncMaterials = (next: ThemePalette3D) => {
      lights.syncTheme(next);
      const c = paletteToThreeColors(next);
      const white = new Color(0xffffff);
      torusMat.color.copy(c.glowA).lerp(white, next.dark ? 0.42 : 0.72);
      torusMat.opacity = next.dark ? 0.28 : 0.2;
      torusMat.envMapIntensity = next.dark ? 1.85 : 1.3;

      lensMat.color.copy(c.glowB).lerp(white, next.dark ? 0.44 : 0.74);
      lensMat.opacity = next.dark ? 0.26 : 0.18;
      lensMat.envMapIntensity = next.dark ? 1.75 : 1.25;

      haloMat.color.copy(c.accent).lerp(white, next.dark ? 0.45 : 0.68);
      haloMat.opacity = next.dark ? 0.36 : 0.24;

      ribbonMat.color.copy(c.glowC).lerp(white, next.dark ? 0.42 : 0.76);
      ribbonMat.opacity = next.dark ? 0.2 : 0.14;
    };
    syncMaterials(palette);

    let targetPtrX = 0;
    let targetPtrY = 0;
    let curPtrX = 0;
    let curPtrY = 0;
    let curScroll = 0;

    const onPointerMove = (event: PointerEvent) => {
      if (isCoarseTouch) return;
      targetPtrX = clamp((event.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
      targetPtrY = clamp((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
    };

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (!isCoarseTouch) return;
      if (typeof event.gamma === "number" && typeof event.beta === "number") {
        targetPtrX = clamp(event.gamma / 36, -1, 1);
        targetPtrY = clamp((event.beta - 45) / 36, -1, 1);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("deviceorientation", onOrientation, { passive: true });

    const syncLayout = (width: number, height: number) => {
      const aspect = width / Math.max(1, height);
      const narrow = aspect < 0.85;
      const spreadX = narrow ? 1.35 : clamp(aspect * 1.95, 2.2, 3.6);
      torusMesh.position.x = spreadX;
      torusMesh.position.y = narrow ? 2.1 : 1.55;
      torusMesh.scale.setScalar(narrow ? 0.78 : 1.0);

      lensGroup.position.x = -spreadX * 0.98;
      lensGroup.position.y = narrow ? -1.95 : -1.45;
      lensGroup.scale.setScalar(narrow ? 0.76 : 1.0);

      ribbonMesh.position.x = narrow ? 0.3 : 0.55;
      ribbonMesh.scale.setScalar(narrow ? 0.78 : 1.0);
    };

    return {
      onResize: syncLayout,
      onThemeChange: syncMaterials,
      onFrame: (dt, elapsed) => {
        const scrollMax = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        const scrollProgress = clamp(window.scrollY / scrollMax, 0, 1);
        curScroll = damp(curScroll, scrollProgress, 4.5, dt);
        curPtrX = damp(curPtrX, targetPtrX, 3.8, dt);
        curPtrY = damp(curPtrY, targetPtrY, 3.8, dt);

        // Kamera bergeser halus mengikuti scroll & pointer (rasa kedalaman ruang)
        camera.position.x = curPtrX * 0.48 + Math.sin(curScroll * Math.PI) * 0.35;
        camera.position.y = -curPtrY * 0.34 - curScroll * 1.15;
        camera.position.z = 7.4 - curScroll * 0.45;
        camera.lookAt(0, -curScroll * 0.65, -1.6);

        // Napas rotasi lambat dan berwibawa
        torusMesh.rotation.x = 0.55 + Math.sin(elapsed * 0.22) * 0.16 + curScroll * 0.55;
        torusMesh.rotation.y = -0.45 + elapsed * 0.11 + curPtrX * 0.18;
        torusMesh.position.y += Math.sin(elapsed * 0.38) * 0.0007;

        lensGroup.rotation.y = elapsed * 0.09 - curPtrX * 0.16;
        lensGroup.rotation.x = Math.cos(elapsed * 0.26) * 0.12 + curPtrY * 0.14;
        haloMesh.rotation.z = 0.2 + elapsed * 0.18;

        ribbonMesh.rotation.x = -0.35 + elapsed * 0.07 + curScroll * 0.65;
        ribbonMesh.rotation.y = 0.6 - elapsed * 0.09;
      },
      dispose: () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("deviceorientation", onOrientation);
      },
    };
  }, []);

  return (
    <SpatialCanvas
      setup={setup}
      fov={38}
      cameraPosition={[0, 0, 7.4]}
      fpsCap={32}
      maxDesktopDpr={1.5}
      maxTouchDpr={1.15}
      ariaHidden
      className="pointer-events-none fixed inset-0 -z-10 forced-colors:hidden contrast-more:hidden"
    />
  );
}
