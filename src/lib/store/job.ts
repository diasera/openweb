import "server-only";
import type { Transaction } from "kysely";
import { DatabaseError } from "pg";
import { writeDb } from "@/lib/db";
import type { DatabaseSchema } from "@/lib/db/schema.gen";

/** Perubahan yang sedang berjalan di dalam satu transaksi. */
export type Change = Transaction<DatabaseSchema>;

/** Penolakan yang wajar, misalnya datanya sudah dihapus. Pesannya untuk pengguna. */
export class Rejected extends Error {
  constructor(
    message: string,
    readonly status = 409,
  ) {
    super(message);
    this.name = "Rejected";
  }
}

/** Baris yang dituju tidak ada, atau baru saja dihapus sesi lain. */
export const gone = (
  message = "Data tidak ditemukan atau sudah berubah. Muat ulang halaman lalu coba lagi.",
) => new Rejected(message, 404);

/** Untuk `executeTakeFirstOrThrow`: perubahan yang tidak mengenai baris apa pun bukan keberhasilan. */
export const orGone = (message?: string) => () => gone(message);

/** Pesan untuk data ganda, dan untuk rujukan yang sudah dihapus. */
interface Breaches {
  duplicate?: string;
  missing?: string;
}

/** Jadikan pelanggaran aturan database yang wajar sebagai penolakan dengan pesan yang jelas. */
export async function rejecting<Result>(
  breaches: Breaches,
  work: () => Promise<Result>,
): Promise<Result> {
  try {
    return await work();
  } catch (error) {
    const code = error instanceof DatabaseError ? error.code : undefined;
    if (code === "23505" && breaches.duplicate) throw new Rejected(breaches.duplicate, 409);
    if (code === "23503" && breaches.missing) throw gone(breaches.missing);
    throw error;
  }
}

/**
 * Satu pekerjaan, satu transaksi: semua perubahannya tersimpan, atau tidak satu
 * pun. Isinya hanya kueri lewat `change`; memindahkan berkas atau menghubungi
 * layanan lain dilakukan di luar, supaya baris tidak terkunci menunggu jaringan.
 *
 * Baris dikunci dari induk ke isinya: kuota, pengunjung, Pin, lagu, anggota.
 * Urutan yang sama di semua pekerjaan membuat keduanya tidak saling menunggu.
 */
export const transaction = <Result>(
  work: (change: Change) => Promise<Result>,
  breaches: Breaches = {},
): Promise<Result> => rejecting(breaches, () => writeDb().transaction().execute(work));

export type Attempt<Result> =
  | { ok: true; data: Result }
  | { ok: false; error: string; status: number };

/**
 * Jalankan pekerjaan dan ubah kegagalannya menjadi pesan yang boleh dilihat.
 * Penolakan membawa pesannya sendiri; galat lain dicatat di server dan
 * pengguna mendapat `fallback`.
 */
export async function attempt<Result>(
  scope: string,
  fallback: string,
  work: () => Promise<Result>,
): Promise<Attempt<Result>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof Rejected) {
      return { ok: false, error: error.message, status: error.status };
    }
    console.error(`[${scope}] gagal`, {
      message: error instanceof Error ? error.message : String(error),
      ...(error instanceof DatabaseError && { code: error.code, constraint: error.constraint }),
    });
    return { ok: false, error: fallback, status: 500 };
  }
}

/** Nilai kolom jsonb: ditulis sebagai teks JSON, `null` tetap kosong. */
export const asJson = (value: object | null | undefined): string | null =>
  value ? JSON.stringify(value) : null;
