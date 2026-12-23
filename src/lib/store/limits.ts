import { type QueryCreator, sql } from "kysely";
import { writeDb } from "@/lib/db";
import type { DatabaseSchema } from "@/lib/db/schema.gen";

/** Satu kuota yang sedang dipakai; `keyHash` sudah disamarkan pemanggilnya. */
export interface Quota {
  scope: string;
  keyHash: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Catat satu pemakaian tiap kuota. Satu perintah atomik, jadi permintaan yang
 * datang bersamaan tidak ada yang terlewat. Barisnya diurutkan supaya dua
 * permintaan tidak saling mengunci.
 */
function countUses(db: QueryCreator<DatabaseSchema>, quotas: readonly Quota[]) {
  const key = (quota: Quota) => `${quota.scope} ${quota.keyHash}`;
  const rows = quotas
    .toSorted((a, b) => (key(a) < key(b) ? -1 : 1))
    .map(({ scope, keyHash, windowSeconds }) => ({
      scope,
      key_hash: keyHash,
      request_count: 1,
      reset_at: sql<string>`now() + make_interval(secs => ${windowSeconds})`,
    }));
  const expired = sql`rate_limits.reset_at <= now()`;
  return db
    .insertInto("rate_limits")
    .values(rows)
    .onConflict((conflict) =>
      conflict.columns(["scope", "key_hash"]).doUpdateSet({
        request_count: sql`case when ${expired} then 1 else rate_limits.request_count + 1 end`,
        reset_at: sql`case when ${expired} then excluded.reset_at else rate_limits.reset_at end`,
        updated_at: sql`now()`,
      }),
    )
    .returning([
      "scope",
      "request_count as uses",
      sql<number>`greatest(1, ceil(extract(epoch from (reset_at - now()))))::integer`.as("wait"),
    ]);
}

/** Detik tunggu terpanjang dari kuota yang sudah habis; 0 = semuanya masih cukup. */
function waitFor(
  quotas: readonly Quota[],
  counted: readonly { scope: string; uses: number; wait: number }[],
): number {
  const limits = new Map(quotas.map((quota) => [quota.scope, quota.limit]));
  return Math.max(
    0,
    ...counted.map(({ scope, uses, wait }) => (uses > (limits.get(scope) ?? 0) ? wait : 0)),
  );
}

/** Pakai satu jatah dari tiap kuota; hasilnya detik tunggu, 0 = boleh dilanjutkan. */
export async function takeQuotas(
  quotas: readonly Quota[],
  db: QueryCreator<DatabaseSchema> = writeDb(),
): Promise<number> {
  return waitFor(quotas, await countUses(db, quotas).execute());
}

/** Gerbang aksi publik dalam satu perjalanan: kuota dan status blokir IP-nya. */
export async function takePublicQuota(
  quota: Quota,
  ip: string | null,
): Promise<{ wait: number; blocked: boolean }> {
  const { blocked, ...counted } = await writeDb()
    .with("used", (db) => countUses(db, [quota]))
    .selectFrom("used")
    .selectAll()
    .select(
      sql<boolean>`exists (select 1 from banned_ips where ip_address = ${ip})`.as("blocked"),
    )
    .executeTakeFirstOrThrow();
  return { wait: waitFor([quota], [counted]), blocked };
}
