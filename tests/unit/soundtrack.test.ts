import { describe, expect, it } from "vitest";
import {
  IDLE_SOUNDTRACK,
  PLAYLIST_RESUME_DELAY_MS,
  beginSoundtrack,
  endSoundtrack,
  playlistOwnsAudio,
  settleSoundtrack,
  shouldAutoplay,
  type PlaylistSnapshot,
} from "@/lib/music/soundtrack";

const track = (id: string) => ({
  id,
  title: `Lagu ${id}`,
  artist: null,
  audio_url: `https://x/${id}.mp3`,
  mime_type: "audio/mpeg",
  duration_seconds: 180,
  sort_order: 0,
});

const owner = (id: string, startSeconds = 0) => ({
  ownerId: `pin-${id}`,
  track: track(id),
  startSeconds,
});

const playing: PlaylistSnapshot = { resume: true, time: 42, hadSource: true };
const silent: PlaylistSnapshot = { resume: false, time: 0, hadSource: false };

describe("Soundtrack konten", () => {
  it("mengingat keadaan playlist saat lagu konten mulai", () => {
    const state = beginSoundtrack(IDLE_SOUNDTRACK, owner("a", 30), playing);
    expect(state.active?.ownerId).toBe("pin-a");
    expect(state.snapshot).toEqual(playing);
  });

  it("tidak menimpa keadaan playlist saat lagu konten berganti", () => {
    const first = beginSoundtrack(IDLE_SOUNDTRACK, owner("a"), playing);
    const second = beginSoundtrack(first, owner("b"), silent);
    expect(second.active?.ownerId).toBe("pin-b");
    expect(second.snapshot).toEqual(playing);
  });

  it("mengabaikan pelepasan dari tampilan yang bukan pemiliknya", () => {
    const state = beginSoundtrack(IDLE_SOUNDTRACK, owner("b"), playing);
    expect(endSoundtrack(state, "pin-a")).toBe(state);
  });

  it("pindah Pin sebelum jeda selesai tidak membunyikan playlist", () => {
    const a = beginSoundtrack(IDLE_SOUNDTRACK, owner("a"), playing);
    const left = endSoundtrack(a, "pin-a");
    expect(left.active).toBeNull();
    const b = beginSoundtrack(left, owner("b"), silent);
    expect(b.snapshot).toEqual(playing);
    expect(settleSoundtrack(b).restore).toBeNull();
  });

  it("melanjutkan playlist setelah ditinggal bila tadinya menyala", () => {
    const left = endSoundtrack(
      beginSoundtrack(IDLE_SOUNDTRACK, owner("a"), playing),
      "pin-a",
    );
    const settled = settleSoundtrack(left);
    expect(settled.restore).toEqual(playing);
    expect(settled.state).toEqual(IDLE_SOUNDTRACK);
  });

  it("tetap senyap setelah ditinggal bila playlist tadinya mati", () => {
    const left = endSoundtrack(
      beginSoundtrack(IDLE_SOUNDTRACK, owner("a"), silent),
      "pin-a",
    );
    expect(settleSoundtrack(left).restore).toEqual(silent);
    expect(settleSoundtrack(left).restore?.resume).toBe(false);
  });

  it("posisi playlist hanya disimpan saat audio milik playlist", () => {
    const a = beginSoundtrack(IDLE_SOUNDTRACK, owner("a"), playing);
    expect(playlistOwnsAudio(IDLE_SOUNDTRACK)).toBe(true);
    expect(playlistOwnsAudio(a)).toBe(false);
    expect(playlistOwnsAudio(endSoundtrack(a, "pin-a"))).toBe(false);
    expect(playlistOwnsAudio(settleSoundtrack(endSoundtrack(a, "pin-a")).state)).toBe(true);
  });

  it("memberi jeda sebelum playlist dilanjutkan", () => {
    expect(PLAYLIST_RESUME_DELAY_MS).toBe(1200);
  });
});

describe("Putar otomatis soundtrack", () => {
  it("menyala bila tampilan memintanya", () => {
    expect(shouldAutoplay({ autoplay: true, muted: false, saveData: false })).toBe(true);
  });

  it("menunggu ketukan saat suara dibisukan atau mode hemat data", () => {
    expect(shouldAutoplay({ autoplay: true, muted: true, saveData: false })).toBe(false);
    expect(shouldAutoplay({ autoplay: true, muted: false, saveData: true })).toBe(false);
  });

  it("tidak menyala untuk tampilan tanpa putar otomatis", () => {
    expect(shouldAutoplay({ autoplay: false, muted: false, saveData: false })).toBe(false);
  });
});
