import { vi } from "vitest";

/**
 * Pengganti modul Next.js yang butuh permintaan sungguhan: cookie disimpan di
 * memori, penyegaran cache dicatat, dan pekerjaan latar langsung dijalankan.
 */

export const jar = new Map<string, string>();
export const cookies = async () => ({
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
  set: (name: string, value: string) => void jar.set(name, value),
  delete: (name: string) => void jar.delete(name),
});

export const requestHeaders = new Headers();
export const headers = async () => requestHeaders;

export const revalidatePath = vi.fn();
export const revalidateTag = vi.fn();
export const updateTag = vi.fn();
export const unstable_cache = <Read>(read: Read) => read;

export const redirect = (path: string) => {
  throw new Error(`dialihkan ke ${path}`);
};

let background: Promise<unknown>[] = [];
export const after = (work: () => unknown) => {
  background.push(Promise.resolve(work()));
};
/** Tunggu semua pekerjaan yang dititipkan lewat `after()`. */
export async function settleBackground(): Promise<void> {
  const running = background;
  background = [];
  await Promise.all(running);
}
