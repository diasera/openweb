import type { PinNeighbor } from "./pin-order";

/**
 * Titipan dari pin yang ditinggalkan ke pin yang dibuka dengan geseran: mulai
 * dari foto mana dan setinggi apa panggung sebelumnya, supaya pergantiannya
 * menyambung. Hanya hidup di memori tab; memuat ulang halaman selalu mulai
 * dari foto pertama.
 */
interface PinEntry {
  /** Pin tujuan, berisi foto yang sudah terlihat saat digeser. */
  pin: PinNeighbor;
  /** `last` = digeser mundur, jadi foto terakhir yang lebih dulu terlihat. */
  at: "first" | "last";
  /** Tinggi panggung yang ditinggalkan; panggung baru bergerak dari sini. */
  stageHeight?: number;
}

let entry: PinEntry | null = null;

export function leavePinEntry(next: PinEntry) {
  entry = next;
}

export function readPinEntry(pinId: string): PinEntry | null {
  return entry?.pin.id === pinId ? entry : null;
}

export function clearPinEntry() {
  entry = null;
}
