/**
 * Jalankan `work` dalam satu transaksi: tersimpan semuanya, atau tidak sama
 * sekali.
 *
 * @template T
 * @param {import("./catalog.mjs").Session} session
 * @param {() => Promise<T>} work
 * @param {{ begin?: string; keep?: boolean }} [options]
 *   `keep: false` membatalkannya di akhir walau berhasil (uji coba).
 * @returns {Promise<T>}
 */
export async function inTransaction(session, work, { begin = "begin", keep = true } = {}) {
  await session.exec(begin);
  try {
    const result = await work();
    await session.exec(keep ? "commit" : "rollback");
    return result;
  } catch (error) {
    // Bila sambungannya sudah putus, database membatalkannya sendiri; yang
    // dilaporkan tetap sebab aslinya.
    await session.exec("rollback").catch(() => {});
    throw error;
  }
}
