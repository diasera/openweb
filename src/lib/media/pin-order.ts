import type { MediaRow } from "@/lib/types/database";
import type { MediaSlide } from "./slides";

/** Kolom ringkas yang cukup untuk menyusun urutan geser. */
export type PinOrderRow = Pick<MediaRow, "id" | "album_id" | "is_pinned" | "created_at">;

/** Tag cache urutan geser; disapu setiap pin terbit, ditarik, atau pindah album. */
export const PIN_ORDER_TAG = "pin-order";

function newestFirst(a: PinOrderRow, b: PinOrderRow): number {
  return Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id);
}

/**
 * Satu urutan untuk menggeser seluruh pin. Pin satu album dirangkai dengan urutan
 * halaman album (sorotan dulu, lalu terbaru) dan berdiri di tempat pin
 * terbarunya; pin tanpa album berdiri sendiri. Karena urutannya tunggal,
 * geser maju lalu mundur selalu kembali ke pin yang sama.
 */
export function orderPins(rows: readonly PinOrderRow[]): string[] {
  const groups = new Map<string, PinOrderRow[]>();
  for (const row of rows.toSorted(newestFirst)) {
    const key = row.album_id ?? row.id;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  // Map menjaga urutan masuk, jadi tiap kelompok sudah berada di posisi pin terbarunya.
  return [...groups.values()].flatMap((group) =>
    group.toSorted((a, b) => Number(b.is_pinned) - Number(a.is_pinned)).map((row) => row.id),
  );
}

/** Pin tetangga: cukup untuk mengintip fotonya sebelum halamannya dimuat. */
export interface PinNeighbor {
  id: string;
  label: string;
  /** Foto yang pertama terlihat bila pin ini dibuka dengan geseran. */
  preview: MediaSlide;
  /** Rasio panggung foto itu di halamannya sendiri (`stageRatios`). */
  stage: number;
}

export interface PinNeighbors {
  previous: PinNeighbor | null;
  next: PinNeighbor | null;
}

export function pinNeighborIds(
  order: readonly string[],
  id: string,
): Record<keyof PinNeighbors, string | null> {
  const index = order.indexOf(id);
  if (index < 0) return { previous: null, next: null };
  return { previous: order[index - 1] ?? null, next: order[index + 1] ?? null };
}
