"use client";

import type { CommunityWrappedData } from "@/lib/wrapped";

const VIDEO_W = 720;
const VIDEO_H = 1280;
const FPS = 30;
const DURATION_SEC = 7.2;
const TOTAL_FRAMES = Math.round(FPS * DURATION_SEC);

function readThemeRgb(name: string, fallback: [number, number, number]): [number, number, number] {
  if (typeof document === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
    return [parts[0]!, parts[1]!, parts[2]!];
  }
  return fallback;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) ** 3;
}

function pickSupportedMime(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = [
    { mimeType: "video/webm;codecs=vp9", ext: "webm" },
    { mimeType: "video/webm;codecs=vp8", ext: "webm" },
    { mimeType: "video/webm", ext: "webm" },
    { mimeType: "video/mp4", ext: "mp4" },
  ];
  for (const item of candidates) {
    if (MediaRecorder.isTypeSupported(item.mimeType)) return item;
  }
  return null;
}

function drawWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  lines.forEach((entry, idx) => {
    ctx.fillText(entry, x, y + idx * lineHeight);
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

/**
 * Ekspor Video Recap Kilas Balik 9:16 (720×1280, 30fps, 100% MIT murni browser)
 * memakai HTML5 Canvas 2D + MediaRecorder tanpa server video maupun lisensi pihak ketiga.
 */
export async function exportWrappedVideoRecap({
  data,
  siteName,
  memberPlural,
  onProgress,
}: {
  data: CommunityWrappedData;
  siteName: string;
  memberPlural: string;
  onProgress?: (ratio: number) => void;
}): Promise<{ filename: string; ext: string }> {
  const format = pickSupportedMime();
  if (!format) {
    throw new Error(
      "Browser ini belum mendukung perekaman video otomatis. Gunakan Kartu Story 9:16 PNG sebagai gantinya.",
    );
  }

  await document.fonts?.ready;

  const canvas = document.createElement("canvas");
  canvas.width = VIDEO_W;
  canvas.height = VIDEO_H;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof canvas.captureStream !== "function") {
    throw new Error("Kanvas perekam video tidak tersedia di perangkat ini.");
  }

  const primary = readThemeRgb("--primary", [230, 0, 35]);
  const accent = readThemeRgb("--accent", [255, 59, 92]);
  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, {
    mimeType: format.mimeType,
    videoBitsPerSecond: 3_600_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: format.mimeType }));
    recorder.onerror = () => reject(new Error("Perekaman video terhenti."));
  });

  const fontDisplay = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const statItems = [
    { label: "Momen Galeri", value: String(data.totals.media) },
    { label: "Artikel Terbit", value: String(data.totals.posts) },
    { label: "Agenda", value: String(data.totals.events) },
    { label: memberPlural, value: String(data.totals.members) },
  ];

  const drawFrame = (frameIndex: number) => {
    const t = frameIndex / FPS;
    const progress = frameIndex / TOTAL_FRAMES;

    // 1. Latar gradien sinematik + kisi spasial 6%
    const bgGrad = ctx.createLinearGradient(0, 0, VIDEO_W, VIDEO_H);
    bgGrad.addColorStop(0, "#09090d");
    bgGrad.addColorStop(0.55, `rgb(${Math.round(primary[0] * 0.35)}, ${Math.round(primary[1] * 0.28)}, ${Math.round(primary[2] * 0.38)})`);
    bgGrad.addColorStop(1, "#0b0d14");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

    // Cahaya orb mengambang
    const ox1 = VIDEO_W * (0.28 + Math.sin(t * 0.9) * 0.14);
    const oy1 = VIDEO_H * (0.24 + Math.cos(t * 0.7) * 0.08);
    const rad1 = ctx.createRadialGradient(ox1, oy1, 10, ox1, oy1, 340);
    rad1.addColorStop(0, `rgba(${primary[0]}, ${primary[1]}, ${primary[2]}, 0.55)`);
    rad1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rad1;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

    const ox2 = VIDEO_W * (0.76 - Math.cos(t * 0.8) * 0.12);
    const oy2 = VIDEO_H * (0.72 + Math.sin(t * 0.65) * 0.08);
    const rad2 = ctx.createRadialGradient(ox2, oy2, 10, ox2, oy2, 320);
    rad2.addColorStop(0, `rgba(${accent[0]}, ${accent[1]}, ${accent[2]}, 0.42)`);
    rad2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rad2;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

    // Grid 6%
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (let x = 0; x < VIDEO_W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VIDEO_H);
      ctx.stroke();
    }
    for (let y = 0; y < VIDEO_H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VIDEO_W, y);
      ctx.stroke();
    }

    // Header bar & progress
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    drawRoundedRect(ctx, 48, 54, VIDEO_W - 96, 6, 3);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, 48, 54, (VIDEO_W - 96) * progress, 6, 3);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = `700 22px ${fontDisplay}`;
    ctx.textAlign = "left";
    ctx.fillText(siteName.toUpperCase(), 48, 108);
    ctx.textAlign = "right";
    ctx.fillText(`KILAS BALIK · ${data.periodLabel.toUpperCase()}`, VIDEO_W - 48, 108);
    ctx.textAlign = "center";

    // Chapter 1 (0 - 2.3s): Hero Tahun & Judul
    if (t < 2.3) {
      const p = easeOutCubic(t / 0.8);
      const fadeOut = t > 1.9 ? 1 - (t - 1.9) / 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p * fadeOut));
      const yearLabel = data.year ? String(data.year) : "ALL";
      const gradText = ctx.createLinearGradient(160, 420, 560, 620);
      gradText.addColorStop(0, `rgb(${primary[0]}, ${primary[1]}, ${primary[2]})`);
      gradText.addColorStop(0.5, "#f472b6");
      gradText.addColorStop(1, "#38bdf8");
      ctx.fillStyle = gradText;
      ctx.font = `800 176px ${fontDisplay}`;
      ctx.fillText(yearLabel, VIDEO_W / 2, 590 + (1 - p) * 44);

      ctx.fillStyle = "#ffffff";
      ctx.font = `700 44px ${fontDisplay}`;
      drawWrappedLines(
        ctx,
        data.year
          ? `Jejak ${siteName} sepanjang ${data.year}`
          : `Perjalanan bersama ${siteName}`,
        VIDEO_W / 2,
        690 + (1 - p) * 28,
        VIDEO_W - 120,
        58,
        3,
      );
      ctx.restore();
    }

    // Chapter 2 (2.2 - 4.7s): 4 Kartu Statistik
    if (t >= 2.2 && t < 4.7) {
      const local = t - 2.2;
      const fadeOut = local > 2.1 ? 1 - (local - 2.1) / 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `700 24px ${fontDisplay}`;
      ctx.fillText("ANGKA BERSAMA", VIDEO_W / 2, 320);

      ctx.fillStyle = "#ffffff";
      ctx.font = `800 48px ${fontDisplay}`;
      ctx.fillText("Tumbuh dalam tiap momen", VIDEO_W / 2, 386);

      statItems.forEach((item, idx) => {
        const p = easeOutCubic((local - idx * 0.14) / 0.55);
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cardW = 296;
        const cardH = 210;
        const x = 52 + col * (cardW + 24);
        const y = 460 + row * (cardH + 24) + (1 - p) * 32;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p * fadeOut));
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        drawRoundedRect(ctx, x, y, cardW, cardH, 32);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.2)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = `800 76px ${fontDisplay}`;
        ctx.fillText(item.value, x + cardW / 2, y + 114);

        ctx.fillStyle = "rgba(255,255,255,0.78)";
        ctx.font = `600 24px ${fontDisplay}`;
        ctx.fillText(item.label, x + cardW / 2, y + 164);
        ctx.restore();
      });
      ctx.restore();
    }

    // Chapter 3 (4.6 - 7.2s): Puncak Bulan, Songfess & Penutup
    if (t >= 4.6) {
      const local = t - 4.6;
      const p = easeOutCubic(local / 0.7);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p));

      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `700 24px ${fontDisplay}`;
      ctx.fillText("SOROTAN TERBAIK", VIDEO_W / 2, 340);

      let cursorY = 430;
      if (data.busiestMonth) {
        ctx.fillStyle = "#ffffff";
        ctx.font = `800 54px ${fontDisplay}`;
        ctx.fillText(`Puncak di ${data.busiestMonth.label}`, VIDEO_W / 2, cursorY + (1 - p) * 20);
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.font = `600 28px ${fontDisplay}`;
        ctx.fillText(`${data.busiestMonth.total} momen terekam`, VIDEO_W / 2, cursorY + 48);
        cursorY += 150;
      }

      if (data.topMessage) {
        ctx.fillStyle = "rgba(255,255,255,0.11)";
        drawRoundedRect(ctx, 56, cursorY, VIDEO_W - 112, 230, 32);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = `700 30px ${fontDisplay}`;
        drawWrappedLines(
          ctx,
          `“${data.topMessage.text}”`,
          VIDEO_W / 2,
          cursorY + 78,
          VIDEO_W - 180,
          42,
          3,
        );
        cursorY += 276;
      }

      if (data.topSong) {
        ctx.fillStyle = `rgba(${primary[0]}, ${primary[1]}, ${primary[2]}, 0.85)`;
        drawRoundedRect(ctx, 110, cursorY, VIDEO_W - 220, 88, 44);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = `700 26px ${fontDisplay}`;
        ctx.fillText(`♪ ${data.topSong.title.slice(0, 32)}`, VIDEO_W / 2, cursorY + 54);
      }

      ctx.fillStyle = "rgba(255,255,255,0.68)";
      ctx.font = `600 24px ${fontDisplay}`;
      ctx.fillText(`Terima kasih telah menjadi bagian dari ${siteName}`, VIDEO_W / 2, VIDEO_H - 96);
      ctx.restore();
    }
  };

  recorder.start(200);
  const frameDurationMs = 1000 / FPS;

  for (let frame = 0; frame < TOTAL_FRAMES; frame += 1) {
    drawFrame(frame);
    onProgress?.((frame + 1) / TOTAL_FRAMES);
    await new Promise((resolve) => setTimeout(resolve, frameDurationMs));
  }

  recorder.stop();
  const blob = await donePromise;
  stream.getTracks().forEach((track) => track.stop());

  const filename = `kilas-balik-recap-${data.year ?? "semua"}.${format.ext}`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { filename, ext: format.ext };
}
