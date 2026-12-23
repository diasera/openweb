import { type RawBuilder, type SelectQueryBuilder, sql, type SqlBool } from "kysely";

/** Jumlah semua baris yang cocok dengan `query`, apa pun kolom dan urutannya. */
export async function countRows<DB, Tables extends keyof DB, Row>(
  query: SelectQueryBuilder<DB, Tables, Row>,
): Promise<number> {
  const { total } = await query
    .clearSelect()
    .clearOrderBy()
    .select((eb) => eb.fn.countAll().as("total"))
    .$castTo<{ total: number }>()
    .executeTakeFirstOrThrow();
  return total;
}

/** Jumlah baris yang memenuhi `condition`, supaya beberapa hitungan cukup satu kueri. */
export const countWhere = (condition: RawBuilder<SqlBool>) =>
  sql<number>`count(*) filter (where ${condition})`;
