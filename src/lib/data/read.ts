/**
 * Untuk bagian halaman yang boleh kosong: kegagalannya dicatat, halamannya
 * tetap tampil. Bacaan lain dibiarkan melempar, supaya versi terakhir yang
 * berhasil tetap disajikan dan error.tsx menawarkan coba lagi.
 */
export async function optionalRead<T>(
  scope: string,
  read: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    console.error(`[data:${scope}] bagian opsional dilewati`, {
      message: error instanceof Error ? error.message : String(error),
    });
    return fallback;
  }
}
