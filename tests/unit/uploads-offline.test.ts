import { expect, it, vi } from "vitest";
import { UPLOAD_INTERRUPTED } from "@/lib/uploads/storage";
import { uploadFile } from "@/lib/uploads/client";

vi.mock("tus-js-client", () => {
  throw new TypeError("Failed to fetch dynamically imported module");
});

it("pustaka unggah yang gagal dimuat dianggap koneksi terputus, dengan izin yang masih berlaku", async () => {
  const permit = vi.fn(async () =>
    Response.json({
      bucket: "media-inbox",
      path: "public/a.mp4",
      signedUrl: "https://proyek.supabase.co/storage/v1/object/upload/sign/media-inbox/public/a.mp4?token=t",
      uploadToken: "t",
      ticket: "tiket",
    }),
  );
  vi.stubGlobal("fetch", permit);
  const video = new File(["isi"], "a.mp4", { type: "video/mp4" });
  Object.defineProperty(video, "size", { value: 20 * 1024 * 1024 });
  await expect(uploadFile("media", video)).rejects.toThrow(UPLOAD_INTERRUPTED);
  await expect(uploadFile("media", video)).rejects.toThrow(UPLOAD_INTERRUPTED);
  expect(permit).toHaveBeenCalledTimes(1);
});
