import { DatabaseError, Pool, types, type PoolClient } from "pg";
import type { PostgresPool, PostgresPoolClient } from "kysely";
import { delay } from "@/lib/utils/concurrency";
import type { ConnectionOptions } from "./connection.mts";
import { VALUE_PARSERS } from "./value-parsers";

/** Sambungan yang menganggur selama ini ditutup. */
const IDLE_MS = 5_000;
const CONNECT_TIMEOUT_MS = 5_000;
/** Lebih lama dari batas di sisi database, yang membatalkan kuerinya lebih dulu. */
const QUERY_TIMEOUT_MS = 25_000;
/** Jeda sebelum mencoba menyambung lagi. */
const RETRY_DELAYS_MS = [150, 600];
/**
 * Jeda setelah akunnya ditolak. Supabase memblokir login seluruh proyek setelah
 * beberapa penolakan beruntun, termasuk untuk perintah cadangan dan migrasi.
 */
const REFUSED_HOLD_MS = 120_000;

type WaitUntil = (work: Promise<unknown>) => void;

interface PoolLimits {
  max: number;
  idleMs?: number;
  queryTimeoutMs?: number;
}

/** Kontrak resmi Next.js untuk menahan fungsi serverless (dokumentasi `after`). */
function platformWaitUntil(): WaitUntil | undefined {
  const holder = globalThis as {
    [key: symbol]: { get?: () => { waitUntil?: WaitUntil } | undefined } | undefined;
  };
  return holder[Symbol.for("@next/request-context")]?.get?.()?.waitUntil;
}

/** Sandinya salah, akunnya belum ada, atau login sedang diblokir karena keduanya. */
const isRefusedLogin = (error: unknown) =>
  error instanceof DatabaseError &&
  (Boolean(error.code?.startsWith("28")) ||
    /user not found in the database|authentication failures|database credentials/.test(error.message));

/**
 * Menahan fungsi sampai sambungan yang baru dilepas sempat ditutup karena
 * menganggur. Setiap pelepasan memperpanjang waktunya dari awal.
 */
function createIdleHold(idleMs: number) {
  let release = () => {};
  return () => {
    const waitUntil = platformWaitUntil();
    if (!waitUntil) return;
    release();
    waitUntil(
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, idleMs + 100);
        release = () => {
          clearTimeout(timer);
          resolve();
        };
      }),
    );
  };
}

/**
 * Sambungan hanya kembali ke antrean bila sehat. Galat dari database (misalnya
 * data ganda) wajar; selain itu berarti sambungannya sendiri yang rusak.
 */
function guardClient(client: PoolClient): PostgresPoolClient {
  let broken = false;
  return Object.create(client, {
    query: {
      value: async (sql: string, parameters: unknown[]) => {
        try {
          return await client.query(sql, parameters);
        } catch (error) {
          broken ||= !(error instanceof DatabaseError);
          throw error;
        }
      },
    },
    release: { value: (destroy?: boolean) => client.release(destroy || broken) },
  });
}

/**
 * Kumpulan sambungan untuk server yang bisa "ditidurkan" di antara dua
 * permintaan. Saat tidur, pengatur waktu berhenti dan pooler bisa memutus
 * sambungan tanpa diketahui, jadi:
 *
 *  - fungsi ditahan sebentar sampai sambungan yang menganggur sempat ditutup;
 *  - sambungan yang menganggur terlalu lama menurut jam dibuang, bukan dipakai;
 *  - gagal menyambung dicoba lagi. Kuerinya belum terkirim, jadi aman diulang;
 *  - akun yang ditolak tidak dicoba terus, karena mengulanginya percuma.
 */
export function createPool(
  connection: ConnectionOptions,
  { max, idleMs = IDLE_MS, queryTimeoutMs = QUERY_TIMEOUT_MS }: PoolLimits,
): PostgresPool {
  const pool = new Pool({
    ...connection,
    max,
    application_name: "openweb",
    idleTimeoutMillis: idleMs,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: queryTimeoutMs,
    allowExitOnIdle: true,
    types: {
      getTypeParser: ((id: number, format?: "text" | "binary") =>
        VALUE_PARSERS[id] ?? types.getTypeParser(id, format)) as typeof types.getTypeParser,
    },
  });
  // Sambungan menganggur yang diputus pooler bukan galat aplikasi; pg sudah membuangnya.
  pool.on("error", (error) => {
    console.warn("[database:pool] sambungan menganggur terputus", { message: error.message });
  });

  const releasedAt = new WeakMap<PoolClient, number>();
  const holdUntilIdle = createIdleHold(idleMs);
  pool.on("release", (_error, client) => {
    releasedAt.set(client, Date.now());
    holdUntilIdle();
  });

  let refusal: { error: Error; until: number } | null = null;

  async function signIn(): Promise<PoolClient> {
    if (refusal && Date.now() < refusal.until) throw refusal.error;
    // Setelah jedanya lewat cukup satu yang mencoba; yang lain masih ditahan.
    if (refusal) refusal.until = Date.now() + REFUSED_HOLD_MS;
    try {
      const client = await pool.connect();
      refusal = null;
      return client;
    } catch (cause) {
      if (!isRefusedLogin(cause)) throw cause;
      const error = new Error(
        "Akun situs ditolak database. Jalankan `npm run db:migrate -- --apply`, lalu nyalakan ulang servernya.",
        { cause },
      );
      refusal = { error, until: Date.now() + REFUSED_HOLD_MS };
      throw error;
    }
  }

  async function connect(): Promise<PostgresPoolClient> {
    for (let attempt = 0; ; ) {
      try {
        const client = await signIn();
        const idleSince = releasedAt.get(client);
        if (idleSince === undefined || Date.now() - idleSince <= idleMs * 2) {
          return guardClient(client);
        }
        client.release(true);
      } catch (error) {
        const wait = RETRY_DELAYS_MS[attempt];
        if (wait === undefined || error === refusal?.error) throw error;
        attempt += 1;
        await delay(wait);
      }
    }
  }

  return { options: pool.options, connect, end: () => pool.end() };
}
