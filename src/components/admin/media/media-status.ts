import type { MediaStatus } from "@/lib/types/database";

/** Label + warna pil status moderasi kaca cair; satu sumber untuk kartu dan editor. */
export const MEDIA_STATUS: Record<MediaStatus, { label: string; className: string }> = {
  pending: {
    label: "Menunggu",
    className:
      "border border-white/30 bg-tone-orange/88 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_4px_12px_-3px_rgb(0_0_0/0.4)] backdrop-blur-md",
  },
  approved: {
    label: "Terbit",
    className:
      "border border-white/30 bg-tone-green/88 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_4px_12px_-3px_rgb(0_0_0/0.4)] backdrop-blur-md",
  },
  rejected: {
    label: "Ditolak",
    className: "media-badge text-white",
  },
};
