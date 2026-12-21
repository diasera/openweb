import { describe, expect, it } from "vitest";
import { resolveUploaderName } from "@/lib/media/metadata";
import { validateUploadDescriptor } from "@/lib/uploads/policy";
import {
  signedResumableUploadEndpoint,
  STORAGE_REJECTED,
  STORAGE_TOO_LARGE,
  storageRejectionMessage,
} from "@/lib/uploads/storage";

const MB = 1024 * 1024;

describe("Unggahan besar (TUS) ke Supabase Storage", () => {
  it("memakai endpoint resumable bertanda tangan di host storage langsung", () => {
    expect(signedResumableUploadEndpoint("https://abcd1234.supabase.co")).toBe(
      "https://abcd1234.storage.supabase.co/storage/v1/upload/resumable/sign",
    );
  });

  it("tetap memakai host yang sama untuk Supabase self-hosted", () => {
    expect(signedResumableUploadEndpoint("http://127.0.0.1:54321/")).toBe(
      "http://127.0.0.1:54321/storage/v1/upload/resumable/sign",
    );
  });
});

describe("Pesan saat Storage menolak unggahan", () => {
  it("menjelaskan batas ukuran untuk status 413", () => {
    expect(storageRejectionMessage(413, "")).toBe(STORAGE_TOO_LARGE);
  });

  it("mengenali pesan ukuran berlebih dari Storage versi lama (status 400)", () => {
    expect(
      storageRejectionMessage(400, '{"message":"The object exceeded the maximum allowed size"}'),
    ).toBe(STORAGE_TOO_LARGE);
  });

  it("tidak menyalahkan koneksi saat tanda tangan ditolak", () => {
    expect(storageRejectionMessage(403, '{"message":"invalid signature"}')).toBe(
      STORAGE_REJECTED,
    );
  });
});

describe("Batas ukuran file mengikuti paket Supabase Free (50 MB)", () => {
  it("menolak video 60 MB sebelum unggahan dimulai", () => {
    const result = validateUploadDescriptor({
      kind: "media",
      name: "klip.mp4",
      type: "video/mp4",
      size: 60 * MB,
    });
    expect(result).toEqual({ ok: false, error: "File terlalu besar (maks 50 MB)." });
  });

  it("menerima video tepat 50 MB", () => {
    const result = validateUploadDescriptor({
      kind: "media",
      name: "klip.mp4",
      type: "video/mp4",
      size: 50 * MB,
    });
    expect(result.ok).toBe(true);
  });

  it("menolak foto 51 MB", () => {
    const result = validateUploadDescriptor({
      kind: "media",
      name: "foto.jpg",
      type: "image/jpeg",
      size: 51 * MB,
    });
    expect(result).toEqual({ ok: false, error: "File terlalu besar (maks 50 MB)." });
  });

  it("menolak lagu 51 MB", () => {
    const result = validateUploadDescriptor({
      kind: "music",
      name: "lagu.mp3",
      type: "audio/mpeg",
      size: 51 * MB,
    });
    expect(result).toEqual({ ok: false, error: "Audio terlalu besar (maks 50 MB)." });
  });
});

describe('Isian "Unggah sebagai" saat membuat Pin', () => {
  it("dipakai juga saat admin yang mengunggah", () => {
    expect(resolveUploaderName("  Nadia  ", "Admin Kelas")).toBe("Nadia");
  });

  it("memakai nama admin bila isiannya kosong", () => {
    expect(resolveUploaderName("", "Admin Kelas")).toBe("Admin Kelas");
  });

  it("kosong untuk kiriman pengunjung tanpa nama", () => {
    expect(resolveUploaderName(null, null)).toBeNull();
  });
});
