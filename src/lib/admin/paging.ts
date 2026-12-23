import type { SelectQueryBuilder } from "kysely";
import { countRows } from "@/lib/db/count";

/** Kontrak daftar admin berhalaman: semua data bisa dijangkau, bukan dipotong. */
export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  totalPages: number;
}

/** Satu halaman dari sebuah kueri beserta jumlah seluruh barisnya. */
export async function readPage<DB, Tables extends keyof DB, Row>(
  query: SelectQueryBuilder<DB, Tables, Row>,
  requested: number,
  size: number,
): Promise<Paged<Row>> {
  const page = Number.isSafeInteger(requested) && requested >= 1 ? requested : 1;
  const [rows, total] = await Promise.all([
    query.limit(size).offset((page - 1) * size).execute(),
    countRows(query),
  ]);
  return { rows: rows as Row[], total, page, totalPages: Math.max(1, Math.ceil(total / size)) };
}
