import { useSyncExternalStore } from "react";
import { SAVED_ITEM_LIMITS } from "@/lib/constants";
import { STORAGE_KEYS, writeStorage } from "@/lib/utils/storage";

/**
 * Koleksi Tersimpan milik perangkat (localStorage), satu sumber untuk tombol
 * Simpan di pin & artikel serta halaman /tersimpan. Perubahan di tab lain
 * ikut tersinkron lewat event `storage`.
 */
export type SavedKind = "pin" | "post";

export interface SavedItem {
  kind: SavedKind;
  id: string;
  savedAt: number;
}

/** Format lama: satu kunci per item, `saved:pin-<id>` / `saved:post-<id>` = "1". */
const LEGACY_PATTERN = /^saved:(pin|post)-(.+)$/;
const EMPTY: SavedItem[] = [];

let cache: SavedItem[] | null = null;
const listeners = new Set<() => void>();

function isSavedItem(value: unknown): value is SavedItem {
  const item = value as SavedItem;
  return (
    typeof value === "object" &&
    value !== null &&
    (item.kind === "pin" || item.kind === "post") &&
    typeof item.id === "string" &&
    typeof item.savedAt === "number"
  );
}

function persist(list: SavedItem[]) {
  // Storage penuh/diblokir: koleksi tetap berlaku di memori selama sesi ini.
  writeStorage(STORAGE_KEYS.savedItems, JSON.stringify(list));
}

function migrateLegacy(list: SavedItem[]): SavedItem[] {
  const legacy: SavedItem[] = [];
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);
    const match = key ? LEGACY_PATTERN.exec(key) : null;
    if (!key || !match) continue;
    if (localStorage.getItem(key) === "1") {
      legacy.push({ kind: match[1] as SavedKind, id: match[2]!, savedAt: 0 });
    }
    localStorage.removeItem(key);
  }
  if (legacy.length === 0) return list;
  const known = new Set(list.map((item) => `${item.kind}:${item.id}`));
  const merged = [
    ...list,
    ...legacy.filter((item) => !known.has(`${item.kind}:${item.id}`)),
  ];
  persist(merged);
  return merged;
}

function read(): SavedItem[] {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.savedItems) ?? "[]",
    );
    const list = Array.isArray(parsed) ? parsed.filter(isSavedItem) : [];
    return migrateLegacy(list);
  } catch {
    return EMPTY;
  }
}

function snapshot(): SavedItem[] {
  cache ??= read();
  return cache;
}

function notify() {
  for (const listener of listeners) listener();
}

/** Perubahan lokal: memori menjadi sumber kebenaran, storage best-effort. */
function commit(list: SavedItem[]) {
  cache = list;
  persist(list);
  notify();
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== STORAGE_KEYS.savedItems) return;
  cache = null;
  notify();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

const serverSnapshot = () => EMPTY;

/** Koleksi terbaru-dulu; kosong saat render server. */
export function useSavedItems(): SavedItem[] {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

export function useIsSaved(kind: SavedKind, id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => snapshot().some((item) => item.kind === kind && item.id === id),
    () => false,
  );
}

/** Simpan/lepas item; mengembalikan status baru. */
export function toggleSaved(kind: SavedKind, id: string): boolean {
  const list = snapshot();
  const saved = list.some((item) => item.kind === kind && item.id === id);
  commit(
    saved
      ? list.filter((item) => !(item.kind === kind && item.id === id))
      : [{ kind, id, savedAt: Date.now() }, ...list].slice(
          0,
          SAVED_ITEM_LIMITS.maxItems,
        ),
  );
  return !saved;
}

/** Simpan tanpa melepas (ketuk dua kali); `true` hanya bila baru disimpan. */
export function saveItem(kind: SavedKind, id: string): boolean {
  if (snapshot().some((item) => item.kind === kind && item.id === id)) return false;
  return toggleSaved(kind, id);
}

/** Lepas item yang sudah tidak tersedia (dihapus/tidak lagi terbit). */
export function forgetSaved(kind: SavedKind, ids: Iterable<string>) {
  const gone = new Set(ids);
  if (gone.size === 0) return;
  const list = snapshot();
  const next = list.filter((item) => !(item.kind === kind && gone.has(item.id)));
  if (next.length !== list.length) commit(next);
}

/** Kosongkan seluruh koleksi Tersimpan di perangkat ini. */
export function clearSaved() {
  commit([]);
}

/** Format JSON cadangan koleksi tersimpan untuk diunduh pengguna. */
export function buildSavedExportJson(items: readonly SavedItem[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      total: items.length,
      items: items.map((item) => ({
        kind: item.kind,
        id: item.id,
        savedAt: item.savedAt ? new Date(item.savedAt).toISOString() : null,
      })),
    },
    null,
    2,
  );
}

/**
 * Impor koleksi dari file JSON cadangan (gabung dengan koleksi lokal saat ini,
 * divalidasi ketat dan dibatasi SAVED_ITEM_LIMITS.maxItems).
 */
export function importSavedFromJson(raw: string): { added: number; total: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Berkas JSON tidak valid atau rusak.");
  }
  const source = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)
      ? (parsed as { items: unknown[] }).items
      : null;
  if (!source) {
    throw new Error("Format cadangan tidak dikenali. Pilih berkas hasil Ekspor JSON.");
  }

  const current = snapshot();
  const seen = new Set(current.map((item) => `${item.kind}:${item.id}`));
  const incoming: SavedItem[] = [];

  for (const entry of source) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as { kind?: unknown; id?: unknown; savedAt?: unknown };
    if (record.kind !== "pin" && record.kind !== "post") continue;
    if (typeof record.id !== "string" || !record.id.trim() || record.id.length > 64) continue;
    const key = `${record.kind}:${record.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const parsedTime =
      typeof record.savedAt === "number"
        ? record.savedAt
        : typeof record.savedAt === "string"
          ? Date.parse(record.savedAt)
          : Date.now();
    incoming.push({
      kind: record.kind,
      id: record.id,
      savedAt: Number.isFinite(parsedTime) ? parsedTime : Date.now(),
    });
  }

  if (incoming.length === 0) {
    return { added: 0, total: current.length };
  }

  const merged = [...incoming, ...current].slice(0, SAVED_ITEM_LIMITS.maxItems);
  commit(merged);
  return { added: incoming.length, total: merged.length };
}
