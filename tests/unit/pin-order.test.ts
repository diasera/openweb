import { describe, expect, it } from "vitest";
import { orderPins, pinNeighborIds, type PinOrderRow } from "@/lib/media/pin-order";

function row(id: string, day: number, extra: Partial<PinOrderRow> = {}): PinOrderRow {
  return {
    id,
    album_id: null,
    is_pinned: false,
    created_at: `2026-12-${String(day).padStart(2, "0")}T07:00:00.000Z`,
    ...extra,
  };
}

describe("Urutan geser antar-Pin", () => {
  it("mengurutkan pin tanpa album dari yang terbaru", () => {
    expect(orderPins([row("lama", 1), row("baru", 9), row("tengah", 5)])).toEqual([
      "baru",
      "tengah",
      "lama",
    ]);
  });

  it("merangkai pin seabum walau diselingi pin lain", () => {
    const rows = [
      row("a1", 10, { album_id: "a" }),
      row("lepas", 8),
      row("a2", 6, { album_id: "a" }),
      row("tua", 2),
    ];
    // Album berdiri di posisi pin terbarunya, lalu semua isinya berurutan.
    expect(orderPins(rows)).toEqual(["a1", "a2", "lepas", "tua"]);
  });

  it("mendahulukan sorotan di dalam album, sama seperti halaman album", () => {
    const rows = [
      row("a1", 10, { album_id: "a" }),
      row("sorotan", 4, { album_id: "a", is_pinned: true }),
      row("a2", 6, { album_id: "a" }),
    ];
    expect(orderPins(rows)).toEqual(["sorotan", "a1", "a2"]);
  });

  it("tetap pasti untuk pin yang diunggah pada detik yang sama", () => {
    const rows = [row("b", 3), row("c", 3), row("a", 3)];
    expect(orderPins(rows)).toEqual(orderPins(rows.toReversed()));
  });
});

describe("Tetangga sebuah Pin", () => {
  const order = ["satu", "dua", "tiga"];

  it("memberi pin sebelum dan sesudahnya", () => {
    expect(pinNeighborIds(order, "dua")).toEqual({ previous: "satu", next: "tiga" });
  });

  it("berhenti di kedua ujung", () => {
    expect(pinNeighborIds(order, "satu").previous).toBeNull();
    expect(pinNeighborIds(order, "tiga").next).toBeNull();
  });

  it("geser maju lalu mundur selalu kembali ke pin yang sama", () => {
    for (const id of order.slice(0, -1)) {
      const { next } = pinNeighborIds(order, id);
      expect(pinNeighborIds(order, next!).previous).toBe(id);
    }
  });

  it("pin di luar daftar tidak punya tetangga", () => {
    expect(pinNeighborIds(order, "asing")).toEqual({ previous: null, next: null });
  });
});
