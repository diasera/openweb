import { randomBytes } from "node:crypto";
import webpush from "web-push";
import {
  accountVerifier,
  DATABASE_ACCOUNTS,
  isAccountVerifier,
} from "../../src/lib/db/connection.mts";
import {
  fingerprint,
  quote,
  readStructure,
  readUnprotectedTables,
  structureProblems,
} from "./catalog.mjs";
import { inTransaction } from "./transaction.mjs";

/**
 * Menyamakan database dengan isi folder `database/` dalam SATU transaksi:
 * semuanya berlaku, atau tidak ada yang berubah sama sekali.
 *
 *  - database kosong: seluruh migrasi dijalankan;
 *  - database versi lama: diadopsi. Isinya diperiksa sebelum dan sesudahnya,
 *    dan satu baris yang berbeda saja membatalkan semuanya;
 *  - database yang sudah diadopsi: hanya yang belum pernah dijalankan.
 */

/** Migrasi pertama = keadaan database lama setelah lewat jembatan. */
const BASELINE = "0001_tables";

/**
 * Kolom yang boleh ditulis ulang jembatan skema lama: dirapikan (huruf kecil,
 * alamat tidak aman, nilai turunan) atau dibuang karena sudah lama mati. Isi
 * semua kolom lain harus sama persis sebelum dan sesudah adopsi.
 */
const BRIDGED_COLUMNS = {
  admins: ["username"],
  blog_posts: ["content_text", "reading_minutes", "updated_at", "views"],
  events: ["url", "updated_at"],
  media: ["updated_at", "thumbnail_url"],
  media_slides: ["thumbnail_url"],
  members: ["slug", "updated_at"],
  notifications: ["url"],
  site_settings: ["hero_badge", "hero_show_title", "hero_title", "updated_at"],
  visitors: ["location"],
};
/** Jembatan juga boleh membuang langganan push yang alamatnya rusak. */
const PRUNED_TABLES = ["push_subscriptions"];

/**
 * @typedef {import("./catalog.mjs").Session} Session
 * @typedef {{ name: string; sql: string; checksum: string }} SqlFile
 * @typedef {{ mode: "fresh" | "adopted" | "current"; migrations: string[]; definitions: string[]; accounts: string[]; secrets: string[]; rows: number; tidied: string[] }} MigrationReport
 *   `rows` dan `tidied` hanya untuk adopsi: jumlah baris yang diperiksa, dan
 *   kolom yang isinya dirapikan jembatan.
 */

/**
 * @param {Session} session
 * @param {{
 *   files: { migrations: SqlFile[]; definitions: SqlFile[]; legacySchema: string; structure: import("./catalog.mjs").Structure | null };
 *   ownerPassword?: string | null;
 *   replaceAccounts?: boolean;
 *   newSecret?: boolean;
 *   dryRun?: boolean;
 *   log?: (message: string) => void;
 * }} options
 *   `ownerPassword` = sandi di DATABASE_URL, asal sandi kedua akun situs;
 *   `replaceAccounts` mengizinkan sandi yang sudah dipakai diganti;
 *   `newSecret` mengganti rahasia sesi, jadi semua orang keluar.
 * @returns {Promise<MigrationReport>}
 */
export function migrate(session, { files, dryRun = false, log = () => {}, ...options }) {
  const work = async () => {
    await session.exec("set local lock_timeout = '10s'; set local statement_timeout = '120s'");
    // Dua pembaruan bersamaan bergantian, bukan bertabrakan.
    await session.query("select pg_advisory_xact_lock(hashtext('openweb:database'))");
    return synchronize(session, files, options, log);
  };
  return inTransaction(session, work, { keep: !dryRun });
}

async function synchronize(session, files, options, log) {
  const { ownerPassword = null, replaceAccounts = false, newSecret = false } = options;
  /** @type {MigrationReport} */
  const report = {
    mode: "current",
    migrations: [],
    definitions: [],
    accounts: [],
    secrets: [],
    rows: 0,
    tidied: [],
  };
  const [found] = await session.query(
    "select to_regclass('openweb.applied') is not null as managed, to_regclass('public.site_settings') is not null as populated",
  );
  if (!found.managed) {
    report.mode = found.populated ? "adopted" : "fresh";
    await createLedger(session);
    if (found.populated) Object.assign(report, await adoptLegacyDatabase(session, files, log));
  }
  report.secrets = await createSecrets(session, newSecret);

  const applied = await readLedger(session);
  const pending = pendingMigrations(files.migrations, applied.migration);
  const legacyApi = await readState(session, "legacy_api");
  await session.query("select set_config('openweb.legacy_api', $1, true)", [legacyApi ?? "off"]);

  for (const file of pending) {
    log(`Menjalankan migrasi ${file.name}`);
    await run(session, file);
    await record(session, "migration", file);
    report.migrations.push(file.name);
  }

  const changed = changedDefinitions(files.definitions, applied.definition);
  // Tabel baru membutuhkan hak dan pemicunya, jadi definisi ikut dijalankan.
  if (changed.length > 0 || pending.length > 0) {
    for (const file of files.definitions) {
      log(`Menerapkan definisi ${file.name}`);
      await run(session, file);
      await record(session, "definition", file);
      report.definitions.push(file.name);
    }
  }

  if (ownerPassword) report.accounts = await syncAccounts(session, ownerPassword, replaceAccounts);

  if (files.structure) {
    const problems = structureProblems(files.structure, await readStructure(session));
    for (const table of await readUnprotectedTables(session)) {
      if (files.structure.tables[table]) {
        problems.push(`tabel ${table} belum dikunci di database/definitions/20_access.sql`);
      }
    }
    if (problems.length > 0) {
      throw new Error(`Struktur database tidak sesuai kode situs:\n- ${problems.join("\n- ")}`);
    }
  }
  return report;
}

/** Buku catatan di skema sendiri, terpisah dari tabel situs. */
async function createLedger(session) {
  await session.exec(`
    create schema openweb;
    create table openweb.applied (
      kind text not null check (kind in ('migration', 'definition')),
      name text not null,
      checksum text not null,
      applied_at timestamptz not null default now(),
      primary key (kind, name)
    );
    create table openweb.state (key text primary key, value text not null);
    create table openweb.secrets (
      name text primary key check (name in ('session', 'push', 'storage')),
      value text not null,
      updated_at timestamptz not null default now()
    );
  `);
}

/** Rahasia yang dibuat sekali secara acak, jadi pemilik situs tidak perlu membuatnya sendiri. */
const GENERATED_SECRETS = {
  /** Penanda tangan sesi, tiket unggah, dan identitas pengunjung. */
  session: () => randomBytes(32).toString("base64url"),
  /** Pasangan kunci Web Push. */
  push: () => JSON.stringify(webpush.generateVAPIDKeys()),
};

/** @returns {Promise<string[]>} nama rahasia yang baru dibuat; nilainya tidak pernah ditampilkan. */
async function createSecrets(session, newSecret) {
  const stored = await session.query("select name from openweb.secrets");
  const known = new Set(stored.map((row) => row.name));
  if (newSecret) known.delete("session");
  const missing = Object.keys(GENERATED_SECRETS).filter((name) => !known.has(name));
  for (const name of missing) {
    await session.query(
      `insert into openweb.secrets (name, value) values ($1, $2)
       on conflict (name) do update set value = excluded.value, updated_at = now()`,
      [name, GENERATED_SECRETS[name]()],
    );
  }
  return missing;
}

async function readLedger(session) {
  const rows = await session.query("select kind, name, checksum from openweb.applied");
  const ledger = { migration: new Map(), definition: new Map() };
  for (const row of rows) ledger[row.kind].set(row.name, row.checksum);
  return ledger;
}

async function readState(session, key) {
  const [row] = await session.query("select value from openweb.state where key = $1", [key]);
  return row?.value ?? null;
}

async function writeState(session, key, value) {
  await session.query(
    "insert into openweb.state (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    [key, value],
  );
}

async function record(session, kind, file) {
  await session.query(
    `insert into openweb.applied (kind, name, checksum) values ($1, $2, $3)
     on conflict (kind, name) do update set checksum = excluded.checksum, applied_at = now()`,
    [kind, file.name, file.checksum],
  );
}

async function run(session, file) {
  try {
    await session.exec(file.sql);
  } catch (error) {
    throw new Error(`${file.name}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}

/** Migrasi yang belum dijalankan. Yang sudah dijalankan tidak boleh berubah atau hilang. */
function pendingMigrations(files, applied) {
  const known = new Map(files.map((file) => [file.name, file]));
  for (const [name, checksum] of applied) {
    const file = known.get(name);
    if (!file) throw new Error(`Migrasi ${name} sudah dijalankan tetapi berkasnya tidak ada.`);
    if (file.checksum !== checksum) {
      throw new Error(
        `Migrasi ${name} sudah dijalankan, jadi isinya tidak boleh diubah. Tulis perubahannya sebagai migrasi baru.`,
      );
    }
  }
  const pending = files.filter((file) => !applied.has(file.name));
  const latest = [...applied.keys()].sort().at(-1);
  const late = latest ? pending.find((file) => file.name < latest) : undefined;
  if (late) {
    throw new Error(`Migrasi ${late.name} harus bernomor setelah ${latest}, yang sudah dijalankan.`);
  }
  return pending;
}

const changedDefinitions = (files, applied) =>
  files.filter((file) => applied.get(file.name) !== file.checksum);

export const PASSWORD_CHANGED =
  "Sandi di DATABASE_URL berbeda dari yang dipakai saat database disiapkan.\n" +
  "Bila sandinya memang baru diganti, jalankan `npm run db:migrate -- --apply --new-password`, " +
  "lalu perbarui DATABASE_URL di tempat situsnya tayang dan deploy ulang. " +
  "Di antara keduanya, situs yang tayang tidak bisa membuka database.";

const accountKey = (account) => `account:${account}`;

/** Akun terbatas yang sandinya bukan dari sandi pemilik ini; `inUse` = sudah pernah diatur. */
async function staleAccounts(session, ownerPassword) {
  const stale = [];
  for (const account of DATABASE_ACCOUNTS) {
    const verifier = await readState(session, accountKey(account));
    if (verifier && isAccountVerifier(verifier, ownerPassword, account)) continue;
    stale.push({ account, inUse: verifier !== null });
  }
  return stale;
}

/**
 * Sandi akun terbatas hanya ditulis saat pertama kali, atau saat diizinkan.
 * Menggantinya memutus situs lain yang masih memakai sandi pemilik yang lama.
 */
async function syncAccounts(session, ownerPassword, replaceAccounts) {
  const stale = await staleAccounts(session, ownerPassword);
  if (!replaceAccounts && stale.some(({ inUse }) => inUse)) throw new Error(PASSWORD_CHANGED);
  for (const { account } of stale) {
    const verifier = accountVerifier(ownerPassword, account);
    await session.exec(`alter role ${account} with login password '${verifier}'`);
    await writeState(session, accountKey(account), verifier);
  }
  return stale.map(({ account }) => account);
}

/**
 * Apakah database ini siap dipakai situs versi ini. Hanya membaca, dan sebagai
 * pemiliknya: akun situs mungkin belum ada, dan mencobanya bisa memblokir login.
 *
 * @param {Session} session
 * @param {{ files: { migrations: SqlFile[]; definitions: SqlFile[] }; ownerPassword: string }} options
 * @returns {Promise<{ empty: boolean; prepared: boolean; signedIn: boolean; pending: string[] }>}
 *   `empty` = belum ada tabel apa pun, jadi tidak ada yang bisa rusak;
 *   `signedIn` = akun situsnya mengikuti sandi pemilik ini; `pending` =
 *   pembaruan yang belum diterapkan.
 */
export async function readReadiness(session, { files, ownerPassword }) {
  const [{ prepared, empty }] = await session.query(`
    select to_regclass('openweb.applied') is not null as prepared,
      not exists (
        select 1 from pg_catalog.pg_class
        where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f')
      ) as empty`);
  if (!prepared) return { empty, prepared, signedIn: false, pending: [] };
  const applied = await readLedger(session);
  const pending = [
    ...pendingMigrations(files.migrations, applied.migration),
    ...changedDefinitions(files.definitions, applied.definition),
  ];
  const signedIn = (await staleAccounts(session, ownerPassword)).length === 0;
  return { empty: false, prepared, signedIn, pending: pending.map((file) => file.name) };
}

/** @returns {Promise<Pick<MigrationReport, "rows" | "tidied">>} */
async function adoptLegacyDatabase(session, files, log) {
  const baseline = files.migrations.find((file) => file.name === BASELINE);
  if (!baseline) throw new Error(`Migrasi ${BASELINE} tidak ditemukan.`);

  // Hanya tabel milik situs; tabel lain buatan pemilik database tidak disentuh.
  const { tables } = await readStructure(session);
  const owned = Object.keys(tables).filter((table) =>
    new RegExp(`create table if not exists public\\.${table}\\b`).test(files.legacySchema),
  );
  log(`Database versi lama ditemukan: ${owned.length} tabel. Mencatat sidik isinya.`);
  // Situs yang sedang tayang tetap bisa membaca; penulisan menunggu sebentar.
  await session.exec(
    `lock table ${owned.map((table) => `public.${quote(table)}`).join(", ")} in share row exclusive mode`,
  );

  // Satu sidik per tabel, ditambah satu per kolom yang boleh dirapikan.
  const parts = {};
  for (const table of owned) {
    const columns = Object.keys(tables[table]);
    const bridged = columns.filter((column) => BRIDGED_COLUMNS[table]?.includes(column));
    const kept = columns.filter((column) => !bridged.includes(column));
    parts[table] = { table, columns: kept };
    for (const column of bridged) {
      parts[`${table}.${column}`] = { table, columns: [...kept, column] };
    }
  }
  const before = await fingerprint(session, parts);

  log("Menjalankan jembatan dari skema lama");
  await run(session, { name: "database/legacy-schema.sql", sql: files.legacySchema });

  const { tables: bridgedTables } = await readStructure(session);
  const remaining = Object.entries(parts).filter(([, { table, columns }]) =>
    columns.every((column) => bridgedTables[table]?.[column]),
  );
  const after = await fingerprint(session, Object.fromEntries(remaining));
  const altered = Object.keys(parts).filter(
    (part) => after[part]?.rows !== before[part].rows || after[part].digest !== before[part].digest,
  );
  const tidied = altered.filter((part) => part.includes(".") || PRUNED_TABLES.includes(part));
  if (tidied.length < altered.length) {
    const lost = altered.filter((part) => !tidied.includes(part));
    throw new Error(
      `Isi tabel ${lost.join(", ")} berubah saat adopsi. Semuanya dibatalkan; database tetap seperti semula.`,
    );
  }

  await record(session, "migration", baseline);
  // Situs versi lama yang masih tayang membutuhkan hak Data API-nya.
  await writeState(session, "legacy_api", "on");
  const rows = owned.reduce((total, table) => total + after[table].rows, 0);
  log(`${owned.length} tabel (${rows} baris) diperiksa sebelum dan sesudah adopsi.`);
  return { rows, tidied };
}
