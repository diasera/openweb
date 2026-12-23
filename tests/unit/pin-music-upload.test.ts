import { describe, expect, it } from "vitest";
import { formatMegabytes } from "@/lib/constants";
import { pinMusicUploadSchema } from "@/lib/media/metadata-schema";
import {
  findTrackByContentHash,
  musicTitleFromFileName,
  pinMusicPayload,
} from "@/lib/music/pin-music";
import type { PinMusic } from "@/lib/music/types";
import { validateUploadDescriptor } from "@/lib/uploads/policy";
import { sha256Hex } from "@/lib/utils/file-hash";

const MB = 1024 * 1024;
const HASH = "a".repeat(64);

function song(size: number) {
  return validateUploadDescriptor({
    kind: "pin-music",
    name: "lagu.mp3",
    type: "audio/mpeg",
    size,
  });
}

function draft(overrides: Partial<PinMusic> = {}): PinMusic {
  return {
    track: {
      id: "draft",
      title: " Lagu Kita ",
      artist: null,
      audio_url: "blob:https://contoh.test/1",
      mime_type: "audio/mpeg",
      duration_seconds: 192,
      sort_order: 0,
    },
    startSeconds: 45,
    ...overrides,
  };
}

describe("Kebijakan unggah lagu kiriman", () => {
  it("mendarat di bucket privat, bukan bucket musik publik", () => {
    expect(song(3 * MB)).toMatchObject({ ok: true, bucket: "music-inbox", extension: "mp3" });
  });

  it("menerima tepat 10 MB dan menolak yang lebih besar", () => {
    expect(song(10 * MB).ok).toBe(true);
    expect(song(10 * MB + 1)).toEqual({
      ok: false,
      error: "Audio terlalu besar (maks 10 MB).",
    });
  });

  it("tidak mengubah batas dan tujuan lagu yang diunggah admin di menu Musik", () => {
    expect(
      validateUploadDescriptor({ kind: "music", name: "a.mp3", type: "audio/mpeg", size: 40 * MB }),
    ).toMatchObject({ ok: true, bucket: "music", extension: "mp3" });
  });

  it("menolak berkas yang bukan audio", () => {
    expect(
      validateUploadDescriptor({ kind: "pin-music", name: "a.jpg", type: "image/jpeg", size: MB }).ok,
    ).toBe(false);
  });
});

describe("Judul awal dari nama berkas", () => {
  it("membuang ekstensi dan garis bawah", () => {
    expect(musicTitleFromFileName("01 - lagu_kita.mp3")).toBe("01 - lagu kita");
  });

  it("dipotong sesuai batas judul", () => {
    expect(musicTitleFromFileName(`${"x".repeat(200)}.mp3`)).toHaveLength(120);
  });
});

describe("Pencegah lagu ganda", () => {
  const library = [
    { id: "a", content_hash: null },
    { id: "b", content_hash: HASH },
  ];

  it("menemukan lagu pustaka dengan berkas yang sama", () => {
    expect(findTrackByContentHash(library, HASH)?.id).toBe("b");
  });

  it("tidak mencocokkan lagu lama tanpa sidik berkas", () => {
    expect(findTrackByContentHash(library, null)).toBeNull();
  });

  it("menghitung SHA-256 berkas dalam bentuk heksadesimal", async () => {
    expect(await sha256Hex(new Blob(["abc"]))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("Label ukuran berkas", () => {
  it("menulis batas bulat dan ukuran berkas dengan satu desimal", () => {
    expect(formatMegabytes(10 * MB)).toBe("10 MB");
    expect(formatMegabytes(3.24 * MB)).toBe("3,2 MB");
    expect(formatMegabytes(20 * 1024)).toBe("0,1 MB");
  });
});

describe("Isi kiriman musik Pin", () => {
  it("kosong bila Pin tanpa musik", () => {
    expect(pinMusicPayload(null, null)).toEqual({});
  });

  it("menunjuk lagu pustaka lewat id", () => {
    expect(pinMusicPayload(draft(), null)).toEqual({
      music: { track_id: "draft", start_seconds: 45 },
    });
  });

  it("mengirim tiket dan metadata lagu yang baru diunggah", () => {
    const music = draft({ upload: { file: new File(["x"], "a.mp3"), contentHash: HASH } });
    const payload = pinMusicPayload(music, "tiket");
    expect(payload).toEqual({
      music_upload: {
        ticket: "tiket",
        title: "Lagu Kita",
        artist: "",
        duration_seconds: 192,
        content_hash: HASH,
        start_seconds: 45,
      },
    });
    expect(pinMusicUploadSchema.safeParse(payload.music_upload).success).toBe(true);
  });

  it("memakai nama berkas bila judulnya dikosongkan", () => {
    const upload = { file: new File(["x"], "senja_di_kampus.mp3"), contentHash: null };
    const music = draft({ upload });
    music.track.title = "  ";
    expect(pinMusicPayload(music, "tiket").music_upload?.title).toBe("senja di kampus");
  });

  it("menolak lagu baru tanpa judul atau dengan sidik berkas palsu", () => {
    const valid = { ticket: "t", title: "A", artist: "", duration_seconds: 1, content_hash: HASH };
    expect(pinMusicUploadSchema.safeParse(valid).success).toBe(true);
    expect(pinMusicUploadSchema.safeParse({ ...valid, title: "  " }).success).toBe(false);
    expect(pinMusicUploadSchema.safeParse({ ...valid, content_hash: "xyz" }).success).toBe(false);
  });
});
