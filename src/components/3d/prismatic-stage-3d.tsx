"use client";

import { useCallback } from "react";
import {
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  OctahedronGeometry,
  TetrahedronGeometry,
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
 * Panggung Prisma Kristal 3D interaktif untuk `PrismaticDisplay` (404, Tahun
 * Kilas Balik, & Story Deck): menggantikan 14 kepingan clip-path 2D dengan
 * oktahedron kaca optik nyata + 10 pecahan tetrahedron mengorbit di ruang Z
 * yang bisa diputar langsung dengan inersia sentuh/pointer.
 */
export function PrismaticStage3D({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const setup = useCallback(
    (ctx: SpatialSceneContext): SpatialSceneController => {
      const { scene, canvas, palette, requestPaint } = ctx;
      const lights = addStudioLights(scene, palette);
      const rig = new Group();
      scene.add(rig);

      // Prisma oktahedron kaca pusat
      const prismGeo = new OctahedronGeometry(compact ? 0.92 : 1.12, 0);
      const prismMat = createOpticalGlassMaterial(palette, {
        opacity: palette.dark ? 0.42 : 0.34,
        roughness: 0.04,
        iridescence: 1.0,
        envMapIntensity: 2.2,
      });
      const prismMesh = new Mesh(prismGeo, prismMat);
      rig.add(prismMesh);

      // Inti tipis bercahaya di dalam oktahedron
      const innerGeo = new OctahedronGeometry(compact ? 0.46 : 0.56, 0);
      const innerMat = new MeshPhysicalMaterial({
        color: new Color(0xffffff),
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 1,
        iridescence: 0.9,
        transparent: true,
        opacity: 0.55,
      });
      const innerMesh = new Mesh(innerGeo, innerMat);
      rig.add(innerMesh);

      // Cincin kaca elips halus mengitari prisma
      const ringGeo = new TorusGeometry(compact ? 1.48 : 1.78, 0.032, 18, 84);
      const ringMat = createOpticalGlassMaterial(palette, {
        opacity: 0.48,
        roughness: 0.04,
        iridescence: 0.95,
        envMapIntensity: 2.0,
      });
      const ringMesh = new Mesh(ringGeo, ringMat);
      ringMesh.rotation.set(1.16, 0.38, 0.14);
      rig.add(ringMesh);

      // 10 kepingan kristal tetrahedron 3D mengorbit pada kedalaman berbeda
      const shardGeo = new TetrahedronGeometry(compact ? 0.14 : 0.18, 0);
      const shardMat = createOpticalGlassMaterial(palette, {
        opacity: 0.54,
        roughness: 0.05,
        iridescence: 1.0,
        envMapIntensity: 2.25,
      });
      const shards: Array<{
        mesh: Mesh;
        radiusX: number;
        radiusY: number;
        radiusZ: number;
        angle: number;
        speed: number;
        spin: [number, number];
      }> = [];

      for (let i = 0; i < 10; i += 1) {
        const mesh = new Mesh(shardGeo, shardMat);
        const s = 0.65 + (i % 4) * 0.24;
        mesh.scale.set(s * 1.25, s * 0.72, s * 0.9);
        rig.add(mesh);
        shards.push({
          mesh,
          radiusX: (compact ? 1.65 : 2.05) + (i % 3) * 0.42,
          radiusY: (compact ? 0.78 : 0.96) + ((i + 1) % 3) * 0.24,
          radiusZ: 0.95 + (i % 2) * 0.55,
          angle: (i / 10) * Math.PI * 2,
          speed: (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 4) * 0.055),
          spin: [0.4 + (i % 3) * 0.22, 0.35 + ((i + 1) % 3) * 0.2],
        });
      }

      const syncTheme = (next: ThemePalette3D) => {
        lights.syncTheme(next);
        const c = paletteToThreeColors(next);
        const white = new Color(0xffffff);
        prismMat.color.copy(c.glowA).lerp(white, next.dark ? 0.35 : 0.62);
        prismMat.opacity = next.dark ? 0.44 : 0.34;
        innerMat.color.copy(c.primary).lerp(c.accent, 0.5);
        ringMat.color.copy(c.glowB).lerp(white, 0.55);
        shardMat.color.copy(c.glowC).lerp(white, 0.58);
      };
      syncTheme(palette);

      const orbit = attachOrbitPointer(canvas, {
        initialRotX: 0.16,
        initialRotY: 0.42,
        idleSpinY: 0.24,
        friction: 3.8,
        pitchReturn: 1.8,
        maxPitch: 0.62,
        onInteract: requestPaint,
      });

      return {
        onThemeChange: syncTheme,
        onFrame: (dt, elapsed) => {
          const st = orbit.step(dt);
          rig.rotation.x = st.rotX;
          rig.rotation.y = st.rotY;

          prismMesh.rotation.y = elapsed * 0.18;
          innerMesh.rotation.x = -elapsed * 0.42;
          innerMesh.rotation.y = elapsed * 0.32;
          ringMesh.rotation.z = 0.14 + elapsed * 0.24;

          for (const sh of shards) {
            const a = sh.angle + elapsed * sh.speed;
            sh.mesh.position.set(
              Math.cos(a) * sh.radiusX,
              Math.sin(a * 1.3) * sh.radiusY,
              Math.sin(a) * sh.radiusZ,
            );
            sh.mesh.rotation.x = elapsed * sh.spin[0];
            sh.mesh.rotation.y = elapsed * sh.spin[1];
          }
        },
        dispose: () => orbit.dispose(),
      };
    },
    [compact],
  );

  return (
    <SpatialCanvas
      setup={setup}
      fov={36}
      cameraPosition={[0, 0, compact ? 4.8 : 5.4]}
      fpsCap={30}
      ariaHidden
      canvasClassName="cursor-grab active:cursor-grabbing touch-pan-y"
      className={className}
    />
  );
}
