"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import {
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  ShapeGeometry,
  SRGBColorSpace,
} from "three";
import { encodeQrMatrix } from "@/lib/qr";
import { createBeveledSlabGeometry, createRoundedRectShape } from "./geometries";
import { damp, normalizeAnglePi } from "./math";
import { attachOrbitPointer, type OrbitPointerController } from "./orbit-input";
import {
  SpatialCanvas,
  type SpatialSceneContext,
  type SpatialSceneController,
} from "./spatial-canvas";
import { addStudioLights } from "./studio-env";
import { rgbToCss, type ThemePalette3D } from "./theme-bridge";

export interface MemberPass3DProps {
  siteName: string;
  name: string;
  roleLabel: string | null;
  nim: string | null;
  bio: string | null;
  photoUrl: string | null;
  isCore: boolean;
  joinedLabel: string | null;
  mediaCount?: number;
  blogCount?: number;
  profileUrl: string;
  hostPath: string;
  /** Sisi yang diminta dari tombol luar ("Balik Kartu"). */
  flipped: boolean;
  /** Naikkan angka untuk mereset sudut kamera ke pose hero awal. */
  resetNonce?: number;
  /** Callback saat pengguna memutar fisik kartu melewati ±90° agar tombol sinkron. */
  onSideChange?: (isBack: boolean) => void;
  fallback?: ReactNode;
  className?: string;
}

const TEX_W = 768;
const TEX_H = 1068;
const CARD_W = 2.42;
const CARD_H = 3.36;
const CARD_R = 0.24;

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ID";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) lines.length = maxLines;
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && words.join(" ").length > lines.join(" ").length) {
    lines[lastIdx] = `${lines[lastIdx]!.replace(/[.,;:!?…]+$/, "")}…`;
  }
  return lines;
}

function paintFrontCanvas(
  canvas: HTMLCanvasElement,
  props: MemberPass3DProps,
  palette: ThemePalette3D,
  avatarImg: HTMLImageElement | null,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  // Latar gradien kaya bertema aktif + lapisan kilau kaca gelap elegan
  const baseGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  baseGrad.addColorStop(0, "#101626");
  baseGrad.addColorStop(0.52, "#0c1020");
  baseGrad.addColorStop(1, "#070912");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  const glow1 = ctx.createRadialGradient(140, 150, 20, 140, 150, 520);
  glow1.addColorStop(0, rgbToCss(palette.primary, 0.52));
  glow1.addColorStop(0.55, rgbToCss(palette.glowA, 0.22));
  glow1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  const glow2 = ctx.createRadialGradient(TEX_W - 110, TEX_H - 180, 30, TEX_W - 110, TEX_H - 180, 540);
  glow2.addColorStop(0, rgbToCss(palette.accent, 0.45));
  glow2.addColorStop(0.55, rgbToCss(palette.glowB, 0.2));
  glow2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Garis spekular halus di bagian atas seperti permukaan kaca kristal
  const topSheen = ctx.createLinearGradient(0, 0, 0, 260);
  topSheen.addColorStop(0, "rgba(255,255,255,0.16)");
  topSheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = topSheen;
  ctx.fillRect(0, 0, TEX_W, 260);

  // Bingkai dalam super tipis
  drawRoundedRectPath(ctx, 22, 22, TEX_W - 44, TEX_H - 44, 54);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header kartu
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(props.siteName.toUpperCase().slice(0, 28), 64, 68);

  ctx.fillStyle = "rgba(255,255,255,0.62)";
  ctx.font = '500 21px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("Kartu Anggota Resmi", 64, 102);

  // Badge kanan atas (INTI / ID)
  const badgeText = props.isCore ? "INTI" : "ID";
  ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
  const badgeW = Math.max(82, ctx.measureText(badgeText).width + 40);
  drawRoundedRectPath(ctx, TEX_W - 64 - badgeW, 64, badgeW, 44, 22);
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, TEX_W - 64 - badgeW / 2, 87);

  // Avatar bundar dengan cincin kaca
  const cx = TEX_W / 2;
  const cy = 335;
  const avatarR = 112;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, avatarR + 12, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fill();
  ctx.lineWidth = props.isCore ? 4 : 2.5;
  ctx.strokeStyle = props.isCore
    ? rgbToCss(palette.accent, 0.92)
    : "rgba(255,255,255,0.42)";
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg && avatarImg.naturalWidth > 0) {
    const scale = Math.max(
      (avatarR * 2) / avatarImg.naturalWidth,
      (avatarR * 2) / avatarImg.naturalHeight,
    );
    const dw = avatarImg.naturalWidth * scale;
    const dh = avatarImg.naturalHeight * scale;
    ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    const avGrad = ctx.createLinearGradient(cx - avatarR, cy - avatarR, cx + avatarR, cy + avatarR);
    avGrad.addColorStop(0, rgbToCss(palette.primary, 0.95));
    avGrad.addColorStop(1, rgbToCss(palette.glowB, 0.95));
    ctx.fillStyle = avGrad;
    ctx.fillRect(cx - avatarR, cy - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = "#ffffff";
    ctx.font = '800 84px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(getInitials(props.name), cx, cy + 4);
  }
  ctx.restore();

  // Nama anggota
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 50px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const nameLines = wrapTextLines(ctx, props.name, TEX_W - 128, 2);
  let yCursor = 492;
  for (const line of nameLines) {
    ctx.fillText(line, cx, yCursor);
    yCursor += 58;
  }

  // Chip Peran & NIM
  const chips: Array<{ label: string; mono?: boolean }> = [];
  if (props.roleLabel) chips.push({ label: props.roleLabel });
  if (props.nim) chips.push({ label: props.nim, mono: true });
  if (chips.length > 0) {
    yCursor += 18;
    const chipDims = chips.map((chip) => {
      ctx.font = chip.mono
        ? '600 22px ui-monospace, SFMono-Regular, monospace'
        : '600 23px system-ui, -apple-system, "Segoe UI", sans-serif';
      return { ...chip, width: Math.min(TEX_W - 140, ctx.measureText(chip.label).width + 42) };
    });
    const totalW = chipDims.reduce((acc, item) => acc + item.width, 0) + (chipDims.length - 1) * 16;
    let xStart = cx - totalW / 2;
    for (const chip of chipDims) {
      drawRoundedRectPath(ctx, xStart, yCursor, chip.width, 46, 23);
      ctx.fillStyle = chip.mono ? "rgba(0,0,0,0.34)" : "rgba(255,255,255,0.18)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.26)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = chip.mono
        ? '600 22px ui-monospace, SFMono-Regular, monospace'
        : '600 23px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(chip.label, xStart + chip.width / 2, yCursor + 24);
      xStart += chip.width + 16;
    }
    yCursor += 68;
  }

  // Kutipan bio singkat
  if (props.bio) {
    yCursor += 18;
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.font = '500 26px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const bioLines = wrapTextLines(ctx, `“${props.bio}”`, TEX_W - 148, 3);
    for (const line of bioLines) {
      ctx.fillText(line, cx, yCursor);
      yCursor += 38;
    }
  }

  // Garis pemisah & footer metadata
  ctx.beginPath();
  ctx.moveTo(64, TEX_H - 134);
  ctx.lineTo(TEX_W - 64, TEX_H - 134);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.font = '500 22px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.textAlign = "left";
  ctx.fillText(props.joinedLabel ?? "Anggota Aktif", 64, TEX_H - 86);

  ctx.textAlign = "right";
  ctx.font = '600 22px ui-monospace, SFMono-Regular, monospace';
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  const rightMeta =
    typeof props.mediaCount === "number" && typeof props.blogCount === "number"
      ? `${props.mediaCount} media · ${props.blogCount} artikel`
      : "Putar untuk QR ↻";
  ctx.fillText(rightMeta, TEX_W - 64, TEX_H - 86);
}

function paintBackCanvas(
  canvas: HTMLCanvasElement,
  props: MemberPass3DProps,
  palette: ThemePalette3D,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  const dark = palette.dark;
  const bg = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  if (dark) {
    bg.addColorStop(0, "#121728");
    bg.addColorStop(1, "#090c17");
  } else {
    bg.addColorStop(0, "#f5f8fd");
    bg.addColorStop(1, "#e8effa");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  const accentGlow = ctx.createRadialGradient(TEX_W * 0.8, 140, 20, TEX_W * 0.8, 140, 500);
  accentGlow.addColorStop(0, rgbToCss(palette.glowA, dark ? 0.24 : 0.26));
  accentGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = accentGlow;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  drawRoundedRectPath(ctx, 22, 22, TEX_W - 44, TEX_H - 44, 54);
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.1)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const ink = dark ? "#f8fafc" : "#0f172a";
  const muted = dark ? "rgba(248,250,252,0.68)" : "rgba(15,23,42,0.64)";

  // Header belakang
  ctx.fillStyle = muted;
  ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(props.siteName.toUpperCase().slice(0, 26), 64, 86);

  drawRoundedRectPath(ctx, TEX_W - 64 - 160, 64, 160, 44, 22);
  ctx.fillStyle = rgbToCss(palette.primary, dark ? 0.26 : 0.14);
  ctx.fill();
  ctx.fillStyle = dark ? "#ffffff" : rgbToCss(palette.primary, 1);
  ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("QR OFFLINE", TEX_W - 64 - 80, 87);

  // Kotak putih bersih pemegang matriks QR (terbaca instan oleh kamera)
  const qrBoxSize = 460;
  const qrBoxX = (TEX_W - qrBoxSize) / 2;
  const qrBoxY = 200;

  ctx.save();
  ctx.shadowColor = dark ? "rgba(0,0,0,0.45)" : "rgba(15,23,42,0.12)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  drawRoundedRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 38);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  try {
    const matrix = encodeQrMatrix(props.profileUrl);
    const quiet = 3;
    const cells = matrix.size + quiet * 2;
    const cellSize = (qrBoxSize - 40) / cells;
    const startX = qrBoxX + 20;
    const startY = qrBoxY + 20;
    ctx.fillStyle = "#0b0f1a";
    for (let r = 0; r < matrix.size; r += 1) {
      const row = matrix.modules[r]!;
      for (let c = 0; c < matrix.size; c += 1) {
        if (row[c]) {
          ctx.fillRect(
            startX + (c + quiet) * cellSize,
            startY + (r + quiet) * cellSize,
            Math.ceil(cellSize),
            Math.ceil(cellSize),
          );
        }
      }
    }
  } catch {
    // Abaikan bila URL melebihi kapasitas QR
  }

  // Nama & alamat singkat
  ctx.fillStyle = ink;
  ctx.font = '800 40px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(props.name.slice(0, 26), TEX_W / 2, 712);

  ctx.fillStyle = muted;
  ctx.font = '500 22px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(props.hostPath.slice(0, 42), TEX_W / 2, 774);

  // Catatan pindai bawah
  ctx.beginPath();
  ctx.moveTo(64, TEX_H - 134);
  ctx.lineTo(TEX_W - 64, TEX_H - 134);
  ctx.strokeStyle = dark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.09)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = muted;
  ctx.font = '500 23px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(
    "Pindai dengan kamera ponsel untuk membuka profil",
    TEX_W / 2,
    TEX_H - 84,
  );
}

/**
 * Mencocokkan UV geometri ShapeGeometry agar merentang mulus dari 0..1 di
 * seluruh permukaan kartu bulat.
 */
function normalizeShapeUvs(geometry: ShapeGeometry, width: number, height: number) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x / width + 0.5, y / height + 0.5);
  }
  uv.needsUpdate = true;
}

/**
 * Kartu ID Digital Fisik 3D (Pillar 2):
 * Lempeng akrilik/kaca ber-bevel nyata dengan dua muka tekstur beresolusi tinggi
 * (Identitas + Foto Profil di depan, QR Code offline tajam di belakang) yang bisa
 * diputar bebas 360° dengan jari/mouse lengkap dengan inersia sudut fisik.
 */
export function MemberPass3D(props: MemberPass3DProps) {
  const propsRef = useRef(props);
  const targetFlipRef = useRef<number | null>(null);
  const resetFlagRef = useRef(false);
  const orbitRef = useRef<OrbitPointerController | null>(null);
  const paintRequestRef = useRef<(() => void) | null>(null);
  const lastReportedBackRef = useRef(props.flipped);

  useEffect(() => {
    propsRef.current = props;
  }, [props]);

  useEffect(() => {
    // Sinkronkan tombol "Balik Kartu" ke target rotY terdekat (0 atau π)
    const orbit = orbitRef.current;
    if (!orbit) return;
    const currentBack = Math.abs(normalizeAnglePi(orbit.state.rotY)) > Math.PI / 2;
    if (currentBack !== props.flipped) {
      const baseTurn = Math.round(orbit.state.rotY / (Math.PI * 2)) * Math.PI * 2;
      targetFlipRef.current = props.flipped ? baseTurn + Math.PI : baseTurn;
      paintRequestRef.current?.();
    }
  }, [props.flipped]);

  useEffect(() => {
    if (!props.resetNonce) return;
    resetFlagRef.current = true;
    paintRequestRef.current?.();
  }, [props.resetNonce]);

  const setup = useCallback((ctx: SpatialSceneContext): SpatialSceneController => {
    const { scene, canvas, palette, renderer, requestPaint } = ctx;
    paintRequestRef.current = requestPaint;
    const lights = addStudioLights(scene, palette);

    const cardGroup = new Group();
    scene.add(cardGroup);

    // Badan akrilik kaca bening ber-bevel tebal (tampak bening saat dilihat dari samping)
    const bodyGeo = createBeveledSlabGeometry(CARD_W, CARD_H, CARD_R, 0.08, 0.032);
    const bodyMat = new MeshPhysicalMaterial({
      color: new Color(0xeef6ff),
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.9,
      iridescenceIOR: 1.38,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 2.2,
    });
    const bodyMesh = new Mesh(bodyGeo, bodyMat);
    cardGroup.add(bodyMesh);

    // Tekstur Depan & Belakang beresolusi tinggi
    const frontCanvas = document.createElement("canvas");
    frontCanvas.width = TEX_W;
    frontCanvas.height = TEX_H;
    const backCanvas = document.createElement("canvas");
    backCanvas.width = TEX_W;
    backCanvas.height = TEX_H;

    let avatarImg: HTMLImageElement | null = null;
    paintFrontCanvas(frontCanvas, propsRef.current, palette, null);
    paintBackCanvas(backCanvas, propsRef.current, palette);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const frontTex = new CanvasTexture(frontCanvas);
    frontTex.colorSpace = SRGBColorSpace;
    frontTex.anisotropy = maxAniso;
    const backTex = new CanvasTexture(backCanvas);
    backTex.colorSpace = SRGBColorSpace;
    backTex.anisotropy = maxAniso;

    const faceShape = createRoundedRectShape(CARD_W - 0.03, CARD_H - 0.03, CARD_R - 0.015);
    const frontGeo = new ShapeGeometry(faceShape, 20);
    normalizeShapeUvs(frontGeo, CARD_W - 0.03, CARD_H - 0.03);
    const backGeo = frontGeo.clone();

    const frontMat = new MeshStandardMaterial({
      map: frontTex,
      roughness: 0.24,
      metalness: 0.08,
      envMapIntensity: 0.85,
    });
    const backMat = new MeshStandardMaterial({
      map: backTex,
      roughness: 0.3,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });

    const frontMesh = new Mesh(frontGeo, frontMat);
    frontMesh.position.z = 0.0735;
    cardGroup.add(frontMesh);

    const backMesh = new Mesh(backGeo, backMat);
    backMesh.position.z = -0.0735;
    backMesh.rotation.y = Math.PI;
    cardGroup.add(backMesh);

    // Muat foto profil secara asinkron tanpa pernah memblokir render awal
    let currentPalette = palette;
    let alive = true;
    const photoUrl = propsRef.current.photoUrl;
    if (photoUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        if (!alive) return;
        avatarImg = img;
        paintFrontCanvas(frontCanvas, propsRef.current, currentPalette, avatarImg);
        frontTex.needsUpdate = true;
        requestPaint();
      };
      img.src = photoUrl;
    }

    const orbit = attachOrbitPointer(canvas, {
      initialRotX: 0.06,
      initialRotY: propsRef.current.flipped ? Math.PI : -0.18,
      friction: 3.4,
      maxPitch: 0.66,
      pitchReturn: 1.4,
      idleSpinY: 0,
      onInteract: () => {
        targetFlipRef.current = null;
        resetFlagRef.current = false;
        requestPaint();
      },
    });
    orbitRef.current = orbit;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        targetFlipRef.current = null;
        orbit.impulse(0, -3.4);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        targetFlipRef.current = null;
        orbit.impulse(0, 3.4);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        const isBack = Math.abs(normalizeAnglePi(orbit.state.rotY)) > Math.PI / 2;
        const baseTurn = Math.round(orbit.state.rotY / (Math.PI * 2)) * Math.PI * 2;
        targetFlipRef.current = isBack ? baseTurn : baseTurn + Math.PI;
        requestPaint();
      }
    };
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "application");
    canvas.setAttribute(
      "aria-label",
      `Kartu ID Digital 3D ${propsRef.current.name}. Seret untuk memutar 360 derajat, tekan panah kiri/kanan untuk memutar, atau Enter untuk membalik sisi QR.`,
    );
    canvas.addEventListener("keydown", onKeyDown);

    return {
      onThemeChange: (next) => {
        currentPalette = next;
        lights.syncTheme(next);
        paintFrontCanvas(frontCanvas, propsRef.current, next, avatarImg);
        paintBackCanvas(backCanvas, propsRef.current, next);
        frontTex.needsUpdate = true;
        backTex.needsUpdate = true;
      },
      onFrame: (dt, elapsed) => {
        // Saat hanya satu frame diminta, sisi QR harus langsung terbaca.
        if (dt === 0 && (resetFlagRef.current || targetFlipRef.current !== null)) {
          orbit.state = {
            rotX: 0.05,
            rotY: propsRef.current.flipped ? Math.PI : -0.18,
            velX: 0,
            velY: 0,
          };
          targetFlipRef.current = null;
          resetFlagRef.current = false;
        } else if (resetFlagRef.current) {
          orbit.state = {
            rotX: damp(orbit.state.rotX, 0.06, 8, dt || 0.016),
            rotY: damp(orbit.state.rotY, propsRef.current.flipped ? Math.PI : -0.18, 8, dt || 0.016),
            velX: 0,
            velY: 0,
          };
          if (Math.abs(orbit.state.rotY - (propsRef.current.flipped ? Math.PI : -0.18)) < 0.01) {
            resetFlagRef.current = false;
          }
        } else if (targetFlipRef.current !== null && !orbit.isDragging) {
          const target = targetFlipRef.current;
          const nextY = damp(orbit.state.rotY, target, 8.5, dt || 0.016);
          const nextX = damp(orbit.state.rotX, 0.05, 6, dt || 0.016);
          orbit.state = { rotX: nextX, rotY: nextY, velX: 0, velY: 0 };
          if (Math.abs(nextY - target) < 0.008) {
            orbit.state = { rotX: nextX, rotY: target, velX: 0, velY: 0 };
            targetFlipRef.current = null;
          }
        } else {
          orbit.step(dt);
        }

        cardGroup.rotation.x = orbit.state.rotX;
        cardGroup.rotation.y = orbit.state.rotY;
        // Napas melayang amat halus ketika tidak sedang diseret
        cardGroup.position.y = orbit.isDragging ? 0 : Math.sin(elapsed * 1.4) * 0.045;

        const isBack = Math.abs(normalizeAnglePi(orbit.state.rotY)) > Math.PI / 2;
        if (isBack !== lastReportedBackRef.current) {
          lastReportedBackRef.current = isBack;
          propsRef.current.onSideChange?.(isBack);
        }
      },
      dispose: () => {
        alive = false;
        orbitRef.current = null;
        paintRequestRef.current = null;
        canvas.removeEventListener("keydown", onKeyDown);
        orbit.dispose();
      },
    };
  }, []);

  return (
    <SpatialCanvas
      setup={setup}
      fov={35}
      cameraPosition={[0, 0, 6.25]}
      maxDesktopDpr={1.75}
      maxTouchDpr={1.35}
      fpsCap={60}
      fallback={props.fallback}
      canvasClassName="cursor-grab active:cursor-grabbing touch-none outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-[1.75rem]"
      className={props.className}
    />
  );
}
