import { describe, expect, it } from "vitest";
import { softenPixels } from "@/lib/media/soft-light";

function fill(width: number, height: number, color: (x: number, y: number) => number[]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set([...color(x, y), 255], (y * width + x) * 4);
  }
  return data;
}

describe("Bidang warna cahaya foto", () => {
  it("tidak menggeser warna foto yang sudah rata, termasuk di tepinya", () => {
    const data = fill(12, 9, () => [120, 120, 120]);
    softenPixels(data, 12, 9);
    expect(new Set(data)).toEqual(new Set([120, 255]));
  });

  it("menghapus detail kecil", () => {
    const data = fill(16, 16, (x, y) => (x === 8 && y === 8 ? [255, 255, 255] : [0, 0, 0]));
    softenPixels(data, 16, 16);
    expect(Math.max(...data.filter((_, i) => i % 4 !== 3))).toBeLessThan(16);
  });

  it("menguatkan warna tanpa mengubah abu-abu", () => {
    const data = fill(8, 8, () => [160, 100, 100]);
    softenPixels(data, 8, 8);
    expect(data[0]).toBeGreaterThan(160);
    expect(data[1]).toBeLessThan(100);
  });
});
