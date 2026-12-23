import "server-only";
import { unstable_cache } from "next/cache";
import { hasDatabase } from "@/lib/db";
import * as demo from "./demo";
import * as database from "./sql";

/** Kontrak bacaan publik; isi demo wajib menyediakan fungsi yang sama. */
export type PublicSource = typeof database;

/**
 * Bacaan publik; hanya di sini ditentukan dari mana datanya berasal. Sumbernya
 * dipilih setiap kali dipanggil.
 */
export function read<Name extends keyof PublicSource>(name: Name): PublicSource[Name] {
  const reader = async (...args: never[]) => {
    const source: PublicSource = hasDatabase() ? database : demo;
    return (source[name] as (...args: never[]) => unknown)(...args);
  };
  return reader as PublicSource[Name];
}

/**
 * Bacaan yang hasilnya disimpan antar-permintaan. Ganti `key` bila bentuk
 * hasilnya berubah: simpanan versi sebelumnya bertahan lintas deploy. Isi demo
 * tidak pernah disimpan, supaya tidak tertinggal setelah database dipasang.
 */
export function stored<Args extends unknown[], Result>(
  reader: (...args: Args) => Promise<Result>,
  key: string,
  options: { revalidate: number; tags: string[] },
): (...args: Args) => Promise<Result> {
  const cached = unstable_cache(reader, [key], options);
  return (...args) => (hasDatabase() ? cached(...args) : reader(...args));
}
