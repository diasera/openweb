export const delay = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Jalankan tugas async dengan batas paralel; urutan hasil mengikuti input.
 * Setelah satu tugas gagal, tugas yang belum dimulai dibatalkan.
 * Dipakai persiapan media (HEIC/preview) dan unggahan carousel agar cepat
 * tanpa membanjiri CPU ponsel atau koneksi.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  const workers = Array.from(
    { length: Math.max(1, Math.min(limit, items.length)) },
    async () => {
      while (!failed && next < items.length) {
        const index = next;
        next += 1;
        try {
          results[index] = await task(items[index], index);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    },
  );
  await Promise.all(workers);
  return results;
}
