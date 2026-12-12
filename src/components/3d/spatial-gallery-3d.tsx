"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
} from "three";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { createBeveledSlabGeometry, createRoundedRectShape } from "./geometries";
import { clamp, computeGalleryArcTransform, damp } from "./math";
import {
  SpatialCanvas,
  type SpatialSceneContext,
  type SpatialSceneController,
} from "./spatial-canvas";
import { addStudioLights } from "./studio-env";
import { rgbToCss, type ThemePalette3D } from "./theme-bridge";

const SLAB_W = 2.02;
const SLAB_H = 2.52;
const SLAB_R = 0.18;
const CARD_TEX_W = 600;
const CARD_TEX_H = 750;
const MAX_CACHED_TEXTURES = 24;

function normalizeFaceUvs(geometry: ShapeGeometry, width: number, height: number) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, pos.getX(i) / width + 0.5, pos.getY(i) / height + 0.5);
  }
  uv.needsUpdate = true;
}

function paintCardTexture(
  canvas: HTMLCanvasElement,
  item: MediaWithSlideCount,
  palette: ThemePalette3D,
  img: HTMLImageElement | null,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, CARD_TEX_W, CARD_TEX_H);

  // Latar lembut sesuai tema saat gambar memuat / untuk kartu video
  const grad = ctx.createLinearGradient(0, 0, CARD_TEX_W, CARD_TEX_H);
  grad.addColorStop(0, palette.dark ? "#131929" : "#dce6f5");
  grad.addColorStop(0.55, rgbToCss(palette.primary, palette.dark ? 0.34 : 0.2));
  grad.addColorStop(1, palette.dark ? "#090d18" : "#cddcf0");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CARD_TEX_W, CARD_TEX_H);

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.max(
      CARD_TEX_W / img.naturalWidth,
      CARD_TEX_H / img.naturalHeight,
    );
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(
      img,
      (CARD_TEX_W - dw) / 2,
      (CARD_TEX_H - dh) / 2,
      dw,
      dh,
    );
  } else {
    // Placeholder artistik lembut bila video atau media belum selesai dimuat
    const orb = ctx.createRadialGradient(
      CARD_TEX_W * 0.5,
      CARD_TEX_H * 0.42,
      24,
      CARD_TEX_W * 0.5,
      CARD_TEX_H * 0.42,
      280,
    );
    orb.addColorStop(0, rgbToCss(palette.accent, 0.55));
    orb.addColorStop(0.6, rgbToCss(palette.glowA, 0.25));
    orb.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, CARD_TEX_W, CARD_TEX_H);

    // Ikon play halus di tengah bila jenisnya video
    if (item.type === "video") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(CARD_TEX_W / 2, CARD_TEX_H * 0.44, 56, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(15, 23, 42, 0.48)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(CARD_TEX_W / 2 - 14, CARD_TEX_H * 0.44 - 22);
      ctx.lineTo(CARD_TEX_W / 2 + 24, CARD_TEX_H * 0.44);
      ctx.lineTo(CARD_TEX_W / 2 - 14, CARD_TEX_H * 0.44 + 22);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
    }
  }

  // Scrim tipis di bagian bawah agar judul tetap terbaca jelas di 3D
  const scrim = ctx.createLinearGradient(0, CARD_TEX_H * 0.62, 0, CARD_TEX_H);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(0.55, "rgba(6,8,16,0.44)");
  scrim.addColorStop(1, "rgba(6,8,16,0.82)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, CARD_TEX_H * 0.62, CARD_TEX_W, CARD_TEX_H * 0.38);

  // Badge kategori kiri atas
  const topLabel = item.category || (item.type === "video" ? "Video" : "Galeri");
  ctx.font = '600 20px system-ui, -apple-system, "Segoe UI", sans-serif';
  const pillW = Math.min(CARD_TEX_W - 64, ctx.measureText(topLabel).width + 36);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(28, 28, pillW, 40, 20);
  ctx.fillStyle = "rgba(10, 14, 24, 0.46)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(topLabel.slice(0, 22), 46, 49);
  ctx.restore();

  // Judul di bagian bawah kartu
  const title = (item.title || item.caption || "Momen Bersama").trim();
  ctx.fillStyle = "#ffffff";
  ctx.font = '700 30px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(title.slice(0, 28), 32, CARD_TEX_H - 54);

  if (item.uploader_name) {
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = '500 20px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(item.uploader_name.slice(0, 32), 32, CARD_TEX_H - 24);
  }
}

interface PooledSlot {
  group: Group;
  frameMat: MeshPhysicalMaterial;
  faceMat: MeshStandardMaterial;
  shadowMat: MeshBasicMaterial;
  assignedItemIndex: number;
}

/** Panggung melengkung muat malas dengan sembilan slot geometri yang dipakai ulang. */
export function SpatialGallery3D({
  items,
  activeIndex,
  onChange,
}: {
  items: MediaWithSlideCount[];
  activeIndex: number;
  onChange: (index: number) => void;
}) {
  const router = useRouter();
  const itemsRef = useRef(items);
  const targetIndexRef = useRef(activeIndex);
  const activeFloatRef = useRef(activeIndex);
  const velocityRef = useRef(0);
  const draggingRef = useRef(false);
  const paintRequestRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    itemsRef.current = items;
    if (targetIndexRef.current !== activeIndex) {
      targetIndexRef.current = activeIndex;
      velocityRef.current = 0;
    }
    paintRequestRef.current?.();
  }, [activeIndex, items]);

  const setup = useCallback(
    (ctx: SpatialSceneContext): SpatialSceneController => {
      const { scene, camera, canvas, palette, renderer, requestPaint } = ctx;
      paintRequestRef.current = requestPaint;
      const lights = addStudioLights(scene, palette);

      const stageGroup = new Group();
      scene.add(stageGroup);

      // Lantai bayangan kaca sangat halus untuk memberi jangkar ruang (Oda Form)
      const floorGeo = new PlaneGeometry(16, 6);
      const floorMat = new MeshBasicMaterial({
        color: new Color(palette.dark ? 0x0b1020 : 0x9bb2d4),
        transparent: true,
        opacity: palette.dark ? 0.16 : 0.08,
        depthWrite: false,
      });
      const floorMesh = new Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, -1.62, -1.4);
      stageGroup.add(floorMesh);

      // Bayangan kontak elips lembut (radial gradient) agar kartu 3D melayang alami tanpa kotak tajam
      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = 256;
      shadowCanvas.height = 128;
      const sCtx = shadowCanvas.getContext("2d");
      if (sCtx) {
        const rg = sCtx.createRadialGradient(128, 64, 8, 128, 64, 118);
        rg.addColorStop(0, "rgba(10, 14, 26, 0.52)");
        rg.addColorStop(0.5, "rgba(10, 14, 26, 0.18)");
        rg.addColorStop(1, "rgba(10, 14, 26, 0)");
        sCtx.fillStyle = rg;
        sCtx.fillRect(0, 0, 256, 128);
      }
      const shadowTex = new CanvasTexture(shadowCanvas);

      // Geometri tunggal dipakai bersama oleh 9 slot kartu (Pola Sarang Laba-Laba)
      const frameGeo = createBeveledSlabGeometry(SLAB_W, SLAB_H, SLAB_R, 0.06, 0.024);
      const faceShape = createRoundedRectShape(SLAB_W - 0.04, SLAB_H - 0.04, SLAB_R - 0.015);
      const faceGeo = new ShapeGeometry(faceShape, 18);
      normalizeFaceUvs(faceGeo, SLAB_W - 0.04, SLAB_H - 0.04);
      const shadowGeo = new PlaneGeometry(SLAB_W * 1.16, 0.72);

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const textureCache = new Map<
        string,
        { texture: CanvasTexture; canvas: HTMLCanvasElement; img: HTMLImageElement | null }
      >();

      let currentPalette = palette;
      let alive = true;

      const getOrCreateTexture = (item: MediaWithSlideCount): CanvasTexture => {
        const existing = textureCache.get(item.id);
        if (existing) return existing.texture;

        // Batasi jumlah tekstur di GPU (LRU sederhana)
        if (textureCache.size >= MAX_CACHED_TEXTURES) {
          const oldestKey = textureCache.keys().next().value;
          if (oldestKey) {
            textureCache.get(oldestKey)?.texture.dispose();
            textureCache.delete(oldestKey);
          }
        }

        const c = document.createElement("canvas");
        c.width = CARD_TEX_W;
        c.height = CARD_TEX_H;
        paintCardTexture(c, item, currentPalette, null);

        const texture = new CanvasTexture(c);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = maxAniso;
        const entry: {
          texture: CanvasTexture;
          canvas: HTMLCanvasElement;
          img: HTMLImageElement | null;
        } = { texture, canvas: c, img: null };
        textureCache.set(item.id, entry);

        if (item.type === "photo" && item.url) {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.decoding = "async";
          img.onload = () => {
            if (!alive || !textureCache.has(item.id)) return;
            entry.img = img;
            paintCardTexture(c, item, currentPalette, img);
            texture.needsUpdate = true;
            requestPaint();
          };
          img.src = item.url;
        }

        return texture;
      };

      const POOL_SIZE = 9;
      const slots: PooledSlot[] = [];
      for (let s = 0; s < POOL_SIZE; s += 1) {
        const group = new Group();
        const frameMat = new MeshPhysicalMaterial({
          color: new Color(0xeef5ff),
          roughness: 0.08,
          metalness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          iridescence: 0.72,
          transparent: true,
          opacity: 0.85,
          envMapIntensity: 1.9,
        });
        const frameMesh = new Mesh(frameGeo, frameMat);
        group.add(frameMesh);

        const faceMat = new MeshStandardMaterial({
          roughness: 0.24,
          metalness: 0.04,
          transparent: true,
          opacity: 1,
          envMapIntensity: 0.7,
        });
        const faceMesh = new Mesh(faceGeo, faceMat);
        faceMesh.position.z = 0.056;
        faceMesh.userData.slotIndex = s;
        frameMesh.userData.slotIndex = s;
        group.add(faceMesh);

        const shadowMat = new MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        });
        const shadowMesh = new Mesh(shadowGeo, shadowMat);
        shadowMesh.rotation.x = -Math.PI / 2;
        shadowMesh.position.set(0, -1.52, 0);
        group.add(shadowMesh);

        group.visible = false;
        stageGroup.add(group);
        slots.push({
          group,
          frameMat,
          faceMat,
          shadowMat,
          assignedItemIndex: -1,
        });
      }

      // Interaksi seret horizontal + klik raycaster pada kartu 3D
      const raycaster = new Raycaster();
      const pointerNdc = new Vector2();
      let pointerId = -1;
      let startX = 0;
      let startY = 0;
      let lastX = 0;
      let lastTs = 0;
      let totalTravel = 0;
      let aspect = 1.6;

      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0 && event.pointerType === "mouse") return;
        draggingRef.current = true;
        pointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        lastX = event.clientX;
        lastTs = performance.now();
        totalTravel = 0;
        velocityRef.current = 0;
        try {
          canvas.setPointerCapture(pointerId);
        } catch {
          // Abaikan
        }
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!draggingRef.current || event.pointerId !== pointerId) return;
        const now = performance.now();
        const dt = Math.max(0.008, (now - lastTs) / 1000);
        const dx = event.clientX - lastX;
        const dy = event.clientY - startY;
        lastX = event.clientX;
        lastTs = now;
        totalTravel += Math.abs(dx) + Math.abs(dy) * 0.25;

        const maxIdx = Math.max(0, itemsRef.current.length - 1);
        const dragDelta = -dx / (aspect < 1 ? 185 : 230);
        const nextFloat = clamp(activeFloatRef.current + dragDelta, -0.35, maxIdx + 0.35);
        activeFloatRef.current = nextFloat;
        velocityRef.current = clamp(dragDelta / dt, -10, 10);
        requestPaint();
      };

      const endPointer = (event: PointerEvent) => {
        if (!draggingRef.current || event.pointerId !== pointerId) return;
        draggingRef.current = false;
        try {
          if (canvas.hasPointerCapture(pointerId)) {
            canvas.releasePointerCapture(pointerId);
          }
        } catch {
          // Abaikan
        }
        pointerId = -1;

        const list = itemsRef.current;
        const maxIdx = Math.max(0, list.length - 1);

        // Klik singkat: cek raycaster apakah menyentuh kartu aktif atau kartu samping
        if (totalTravel < 9 && Math.abs(event.clientX - startX) < 9) {
          const rect = canvas.getBoundingClientRect();
          pointerNdc.set(
            ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
          );
          raycaster.setFromCamera(pointerNdc, camera);
          const hits = raycaster.intersectObjects(stageGroup.children, true);
          const hit = hits.find((h) => typeof h.object.userData.slotIndex === "number");
          if (hit) {
            const slot = slots[hit.object.userData.slotIndex as number];
            if (slot && slot.assignedItemIndex >= 0) {
              const targetIdx = slot.assignedItemIndex;
              if (targetIdx === targetIndexRef.current && list[targetIdx]) {
                router.push(`/pin/${list[targetIdx]!.id}` as Route);
                return;
              }
              targetIndexRef.current = targetIdx;
              velocityRef.current = 0;
              onChange(targetIdx);
              requestPaint();
              return;
            }
          }
        }

        // Proyeksikan momentum ke kartu terdekat
        const projected = Math.round(activeFloatRef.current + velocityRef.current * 0.16);
        const snapped = clamp(projected, 0, maxIdx);
        targetIndexRef.current = snapped;
        onChange(snapped);
        requestPaint();
      };

      const onWheel = (event: WheelEvent) => {
        const horiz = Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey;
        if (!horiz) return;
        event.preventDefault();
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        const maxIdx = Math.max(0, itemsRef.current.length - 1);
        const next = clamp(targetIndexRef.current + (delta > 0 ? 1 : -1), 0, maxIdx);
        targetIndexRef.current = next;
        onChange(next);
        requestPaint();
      };

      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", endPointer);
      canvas.addEventListener("pointercancel", endPointer);
      canvas.addEventListener("wheel", onWheel, { passive: false });

      return {
        onResize: (w, h) => {
          aspect = w / Math.max(1, h);
          camera.position.z = aspect < 0.9 ? 6.4 : 5.4;
          camera.lookAt(0, -0.05, 0);
        },
        onThemeChange: (next) => {
          currentPalette = next;
          lights.syncTheme(next);
          floorMat.color.set(next.dark ? 0x0b1020 : 0x9bb2d4);
          floorMat.opacity = next.dark ? 0.16 : 0.08;
          for (const [id, cached] of textureCache.entries()) {
            const match = itemsRef.current.find((item) => item.id === id);
            if (match) {
              paintCardTexture(cached.canvas, match, next, cached.img);
              cached.texture.needsUpdate = true;
            }
          }
        },
        onFrame: (dt, elapsed) => {
          const list = itemsRef.current;
          const maxIdx = Math.max(0, list.length - 1);

          if (!draggingRef.current && dt === 0) {
            activeFloatRef.current = targetIndexRef.current;
          } else if (!draggingRef.current) {
            const safeDt = Math.min(0.05, dt);
            activeFloatRef.current = damp(
              activeFloatRef.current,
              clamp(targetIndexRef.current, 0, maxIdx),
              7.5,
              safeDt,
            );
          }

          const centerIdx = clamp(Math.round(activeFloatRef.current), 0, maxIdx);
          const halfWindow = Math.floor(POOL_SIZE / 2);

          for (let s = 0; s < POOL_SIZE; s += 1) {
            const slot = slots[s]!;
            const itemIdx = centerIdx - halfWindow + s;
            const item = list[itemIdx];

            if (!item) {
              slot.group.visible = false;
              slot.assignedItemIndex = -1;
              continue;
            }

            const tr = computeGalleryArcTransform(itemIdx, activeFloatRef.current, aspect);
            if (!tr.visible) {
              slot.group.visible = false;
              slot.assignedItemIndex = -1;
              continue;
            }

            if (slot.assignedItemIndex !== itemIdx) {
              slot.assignedItemIndex = itemIdx;
              const tex = getOrCreateTexture(item);
              if (slot.faceMat.map !== tex) {
                slot.faceMat.map = tex;
                slot.faceMat.needsUpdate = true;
              }
            }

            const isHero = Math.abs(itemIdx - activeFloatRef.current) < 0.35;
            const breath = isHero ? Math.sin(elapsed * 1.45) * 0.032 : 0;

            slot.group.visible = true;
            slot.group.position.set(tr.x, tr.y + breath, tr.z);
            slot.group.rotation.set(0, tr.rotY, tr.rotZ);
            slot.group.scale.setScalar(tr.scale);
            slot.faceMat.opacity = tr.opacity;
            slot.frameMat.opacity = tr.opacity * 0.85;
            slot.shadowMat.opacity = tr.opacity * (currentPalette.dark ? 0.58 : 0.34);
          }
        },
        dispose: () => {
          alive = false;
          paintRequestRef.current = null;
          canvas.removeEventListener("pointerdown", onPointerDown);
          canvas.removeEventListener("pointermove", onPointerMove);
          canvas.removeEventListener("pointerup", endPointer);
          canvas.removeEventListener("pointercancel", endPointer);
          canvas.removeEventListener("wheel", onWheel);
          for (const cached of textureCache.values()) {
            cached.texture.dispose();
          }
          textureCache.clear();
          frameGeo.dispose();
          faceGeo.dispose();
          shadowGeo.dispose();
          shadowTex.dispose();
        },
      };
    },
    [onChange, router],
  );

  return (
    <SpatialCanvas
      setup={setup}
      fov={38}
      cameraPosition={[0, 0, 5.4]}
      maxDesktopDpr={1.75}
      maxTouchDpr={1.35}
      fpsCap={60}
      canvasClassName="cursor-grab active:cursor-grabbing touch-pan-y"
      className="h-full w-full"
    />
  );
}
