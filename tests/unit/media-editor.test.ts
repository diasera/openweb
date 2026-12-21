import { describe, expect, it } from "vitest";
import {
  DEFAULT_PHOTO_RECIPE,
  exportPhotoForProfile,
  getPhotoEditorProfile,
  lossyFallbackMime,
  photoExceedsProfile,
} from "@/lib/media-editor";

const media = getPhotoEditorProfile("media");

describe("Foto Pin diperkecil sebelum diunggah", () => {
  it("foto kamera dan tangkapan layar di atas 2048 px melebihi batas profil media", () => {
    expect(photoExceedsProfile({ width: 4032, height: 3024 }, media)).toBe(true);
    expect(photoExceedsProfile({ width: 1179, height: 2556 }, media)).toBe(true);
  });

  it("foto yang sudah dalam batas dibiarkan apa adanya", () => {
    expect(photoExceedsProfile({ width: 2048, height: 1536 }, media)).toBe(false);
    expect(photoExceedsProfile({ width: 1080, height: 1350 }, media)).toBe(false);
  });

  it("hasil editor yang sudah sesuai profil dipakai ulang tanpa encode ulang", async () => {
    const edited = new File(["x"], "foto-edited.webp", { type: "image/webp" });
    const result = await exportPhotoForProfile(
      edited,
      DEFAULT_PHOTO_RECIPE,
      { width: 2048, height: 1365 },
      media,
    );
    expect(result.file).toBe(edited);
  });
});

describe("Browser tanpa encoder WebP untuk canvas", () => {
  it("sumber JPEG dikodekan ulang sebagai JPEG, bukan PNG lossless", () => {
    expect(lossyFallbackMime("image/webp", "image/png", "image/jpeg")).toBe("image/jpeg");
  });

  it("tidak mengubah apa pun bila WebP berhasil dibuat", () => {
    expect(lossyFallbackMime("image/webp", "image/webp", "image/jpeg")).toBeNull();
  });

  it("sumber yang bisa transparan tetap PNG agar alpha tidak hilang", () => {
    expect(lossyFallbackMime("image/webp", "image/png", "image/png")).toBeNull();
  });

  it("profil yang memang meminta PNG tidak diubah", () => {
    expect(lossyFallbackMime("image/png", "image/png", "image/jpeg")).toBeNull();
  });
});
