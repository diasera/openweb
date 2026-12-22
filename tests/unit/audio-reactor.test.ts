import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioReactorController } from "@/lib/audio/audio-reactor";

/** Halaman tiruan: `visuals` = ada elemen yang membaca `--audio-*`. */
function fakePage(visuals: boolean) {
  const setProperty = vi.fn();
  const frames: FrameRequestCallback[] = [];
  const listeners = { addEventListener: () => {}, removeEventListener: () => {} };
  vi.stubGlobal("window", listeners);
  vi.stubGlobal("document", {
    ...listeners,
    hidden: false,
    documentElement: { style: { setProperty }, dataset: {} },
    querySelector: () => (visuals ? {} : null),
  });
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  return {
    setProperty,
    /** Jalankan dua detik lagu, 30 bingkai per detik. */
    play() {
      const start = performance.now();
      for (let tick = 1; tick <= 60; tick += 1) frames.shift()?.(start + tick * 34);
    },
  };
}

describe("Reaktor audio", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("tidak menghitung ulang gaya halaman bila tidak ada visual yang memakainya", () => {
    const page = fakePage(false);
    const reactor = new AudioReactorController();
    reactor.start({ crossOrigin: null } as HTMLAudioElement);
    page.play();
    const moving = page.setProperty.mock.calls.filter(([, value]) => value !== "0.000");
    expect(moving).toEqual([]);
    expect(page.setProperty.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it("tetap menggerakkan visual yang ada di halaman", () => {
    const page = fakePage(true);
    const reactor = new AudioReactorController();
    reactor.start({ crossOrigin: null } as HTMLAudioElement);
    page.play();
    const energy = page.setProperty.mock.calls.filter(
      ([name, value]) => name === "--audio-energy" && value !== "0.000",
    );
    expect(energy.length).toBeGreaterThan(5);
  });
});
