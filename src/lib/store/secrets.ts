import { sql } from "kysely";
import { writeDb } from "@/lib/db";

/** Rahasia milik situs ini; tabelnya hanya bisa dibuka server. */
export type SecretName = "session" | "push" | "storage";
export type StoredSecrets = Partial<Record<SecretName, string>>;

export async function readSecrets(): Promise<StoredSecrets> {
  const { rows } = await sql<{ name: SecretName; value: string }>`
    select name, value from openweb.secrets
  `.execute(writeDb());
  return Object.fromEntries(rows.map(({ name, value }) => [name, value]));
}

export async function saveSecret(name: SecretName, value: string): Promise<void> {
  await sql`
    insert into openweb.secrets (name, value) values (${name}, ${value})
    on conflict (name) do update set value = excluded.value, updated_at = now()
  `.execute(writeDb());
}
