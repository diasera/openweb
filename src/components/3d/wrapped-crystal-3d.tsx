"use client";

import { useCallback } from "react";
import {
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshPhysicalMaterial,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { attachOrbitPointer } from "./orbit-input";
import {
  SpatialCanvas,
  type SpatialSceneContext,
  type SpatialSceneController,
} from "./spatial-canvas";
import { addStudioLights, createOpticalGlassMaterial } from "./studio-env";
import { paletteToThreeColors, type ThemePalette3D } from "./theme-bridge";

/**
 * Trofi Kristal Refraktif 3D untuk hero `/kilas-balik` (Pillar 4):
 * Kristal oktahedral kaca berlapis berfaset yang membiaskan warna tema
 * komunitas di dalam dua cincin orbit spekular; dapat diputar 360° dengan inersia.
 */
export function WrappedCrystal3D({
  label = "Trofi kristal 3D Kilas Balik. Geser untuk memutar.",
  paused = false,
  className,
}: {
  label?: string;
  paused?: boolean;
  className?: string;
}) {
  const setup = useCallback((ctx: SpatialSceneContext): SpatialSceneController => {
    const { scene, canvas, palette, requestPaint } = ctx;
    const lights = addStudioLights(scene, palette);
    const rig = new Group();
    scene.add(rig);

    // Permata inti berwarna tema di dalam kristal
    const coreGeo = new IcosahedronGeometry(0.54, 0);
    const coreMat = new MeshPhysicalMaterial({
      color: new Color(0xffffff),
      roughness: 0.14,
      metalness: 0.3,
      clearcoat: 1,
      iridescence: 1,
      transparent: true,
      opacity: 0.85,
      envMapIntensity: 2.2,
    });
    const coreMesh = new Mesh(coreGeo, coreMat);
    coreMesh.scale.set(0.84, 1.32, 0.84);
    rig.add(coreMesh);

    // Cangkang kristal oktahedral memanjang (bentuk piala kaca elegan)
    const shellGeo = new OctahedronGeometry(1.12, 0);
    const shellMat = createOpticalGlassMaterial(palette, {
      opacity: 0.44,
      roughness: 0.03,
      iridescence: 1.0,
      envMapIntensity: 2.4,
    });
    const shellMesh = new Mesh(shellGeo, shellMat);
    shellMesh.scale.set(0.82, 1.24, 0.82);
    rig.add(shellMesh);

    // Dua cincin halo tipis miring
    const haloAGeo = new TorusGeometry(1.52, 0.03, 18, 92);
    const haloAMat = createOpticalGlassMaterial(palette, {
      opacity: 0.58,
      roughness: 0.04,
      iridescence: 0.95,
      envMapIntensity: 2.2,
    });
    const haloA = new Mesh(haloAGeo, haloAMat);
    haloA.rotation.set(1.12, 0.35, 0.18);
    rig.add(haloA);

    const haloBGeo = new TorusGeometry(1.26, 0.022, 16, 80);
    const haloBMat = createOpticalGlassMaterial(palette, {
      opacity: 0.46,
      roughness: 0.05,
      iridescence: 0.85,
      envMapIntensity: 2.0,
    });
    const haloB = new Mesh(haloBGeo, haloBMat);
    haloB.rotation.set(-0.92, 0.82, -0.2);
    rig.add(haloB);

    // 6 butir cahaya kristal mengorbit
    const sparkGeo = new SphereGeometry(0.068, 16, 16);
    const sparkMat = createOpticalGlassMaterial(palette, {
      opacity: 0.82,
      roughness: 0.02,
      iridescence: 1.0,
      envMapIntensity: 2.5,
    });
    const sparks: Array<{ mesh: Mesh; r: number; speed: number; phase: number; y: number }> = [];
    for (let i = 0; i < 6; i += 1) {
      const mesh = new Mesh(sparkGeo, sparkMat);
      rig.add(mesh);
      sparks.push({
        mesh,
        r: 1.48 + (i % 2) * 0.24,
        speed: (i % 2 === 0 ? 1 : -1) * (0.34 + i * 0.05),
        phase: (i / 6) * Math.PI * 2,
        y: ((i % 3) - 1) * 0.42,
      });
    }

    const syncTheme = (next: ThemePalette3D) => {
      lights.syncTheme(next);
      const c = paletteToThreeColors(next);
      const white = new Color(0xffffff);
      coreMat.color.copy(c.primary).lerp(c.accent, 0.48);
      shellMat.color.copy(c.glowA).lerp(white, 0.56);
      haloAMat.color.copy(c.glowB).lerp(white, 0.52);
      haloBMat.color.copy(c.glowC).lerp(white, 0.55);
      sparkMat.color.copy(white);
    };
    syncTheme(palette);

    const orbit = attachOrbitPointer(canvas, {
      initialRotX: 0.14,
      initialRotY: 0.45,
      idleSpinY: 0.36,
      friction: 3.2,
      pitchReturn: 1.8,
      maxPitch: 0.65,
      lockVertical: true,
      onInteract: requestPaint,
    });

    return {
      onThemeChange: syncTheme,
      onFrame: (dt, elapsed) => {
        const st = orbit.step(dt);
        rig.rotation.x = st.rotX;
        rig.rotation.y = st.rotY;
        rig.position.y = Math.sin(elapsed * 1.35) * 0.065;

        coreMesh.rotation.y = -elapsed * 0.55;
        haloA.rotation.z = 0.18 + elapsed * 0.34;
        haloB.rotation.z = -0.2 - elapsed * 0.42;

        for (const sp of sparks) {
          const a = sp.phase + elapsed * sp.speed;
          sp.mesh.position.set(
            Math.cos(a) * sp.r,
            sp.y + Math.sin(a * 1.5) * 0.18,
            Math.sin(a) * sp.r * 0.8,
          );
        }
      },
      dispose: () => orbit.dispose(),
    };
  }, []);

  return (
    <SpatialCanvas
      setup={setup}
      fov={35}
      cameraPosition={[0, 0, 5.1]}
      fpsCap={30}
      paused={paused}
      role="img"
      ariaLabel={label}
      canvasClassName="cursor-grab active:cursor-grabbing touch-pan-y"
      className={className}
    />
  );
}
