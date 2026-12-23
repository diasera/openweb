import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { quote, readStructure } from "./catalog.mjs";
import { ROOT } from "./files.mjs";
import { inTransaction } from "./transaction.mjs";

const pack = promisify(gzip);
const unpack = promisify(gunzip);

/** Batas satu kiriman: cukup kecil untuk memori, cukup besar agar tidak bolak-balik. */
const BATCH_ROWS = 500;
const BATCH_CHARACTERS = 1_000_000;
const MANIFEST = "manifest.json";
const FORMAT = 1;

/**
 * @typedef {import("./catalog.mjs").Session} Session
 * @typedef {{ rows: number; columns: string[]; sha256: string }} TableRecord
 * @typedef {{ format: number; createdAt: string; server: string; tables: Record<string, TableRecord> }} Manifest
 */

const digest = (text) => createHash("sha256").update(text).digest("hex");
const splitLines = (text) => (text === "" ? [] : text.split("\n"));

/** `cadangan/2026-01-31_080000`, menurut jam komputer yang menjalankannya. */
export function newBackupFolder(now = new Date()) {
  return `${ROOT}cadangan/${now.toLocaleString("sv-SE").replace(" ", "_").replaceAll(":", "")}`;
}

/**
 * Simpan seluruh tabel `public` ke satu folder. Semua tabel dibaca dari satu
 * potret waktu yang sama, jadi hubungan antartabel selalu utuh walau situs
 * sedang dipakai.
 *
 * @param {Session} session
 * @param {string} folder
 * @param {{ log?: (message: string) => void }} [options]
 * @returns {Promise<Manifest>}
 */
export async function backup(session, folder, { log = () => {} } = {}) {
  await mkdir(folder, { recursive: true });
  if ((await readdir(folder)).length > 0) throw new Error(`Folder ${folder} tidak kosong.`);

  return inTransaction(session, () => saveTables(session, folder, log), {
    begin: "begin isolation level repeatable read read only",
    keep: false,
  });
}

async function saveTables(session, folder, log) {
  await session.exec("set local timezone = 'UTC'");
  const [{ version }] = await session.query("select version() as version");
  const { tables } = await readStructure(session);
  /** @type {Manifest} */
  const manifest = {
    format: FORMAT,
    createdAt: new Date().toISOString(),
    server: String(version).split(" ").slice(0, 2).join(" "),
    tables: {},
  };
  for (const [table, shape] of Object.entries(tables)) {
    const lines = await readRows(session, table);
    const [{ total }] = await session.query(
      `select count(*)::int as total from public.${quote(table)}`,
    );
    if (lines.length !== total) {
      throw new Error(`Tabel ${table} terbaca ${lines.length} dari ${total} baris.`);
    }
    const text = lines.join("\n");
    await writeFile(`${folder}/${table}.ndjson.gz`, await pack(text));
    manifest.tables[table] = { rows: total, columns: Object.keys(shape), sha256: digest(text) };
    log(`${table}: ${total} baris`);
  }
  // Manifest ditulis paling akhir: folder tanpa manifest berarti belum selesai.
  await writeFile(`${folder}/${MANIFEST}`, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

/** Seluruh baris satu tabel sebagai JSON, dibaca bertahap dengan kursor. */
async function readRows(session, table) {
  const lines = [];
  await session.exec(
    `declare table_rows no scroll cursor for select row_to_json(t)::text as line from public.${quote(table)} as t`,
  );
  for (;;) {
    const rows = await session.query(`fetch ${BATCH_ROWS} from table_rows`);
    for (const row of rows) lines.push(row.line);
    if (rows.length < BATCH_ROWS) break;
  }
  await session.exec("close table_rows");
  return lines;
}

/**
 * Baca seluruh cadangan dan pastikan tiap berkasnya masih seperti saat dibuat.
 *
 * @param {string} folder
 * @returns {Promise<{ manifest: Manifest; lines: Map<string, string[]> }>}
 */
export async function openBackup(folder) {
  /** @type {Manifest} */
  let manifest;
  try {
    manifest = JSON.parse(await readFile(`${folder}/${MANIFEST}`, "utf8"));
  } catch {
    throw new Error(`Cadangan di ${folder} tidak lengkap: ${MANIFEST} tidak terbaca.`);
  }
  if (manifest.format !== FORMAT) throw new Error("Format cadangan ini tidak dikenali.");

  const lines = new Map();
  for (const [table, record] of Object.entries(manifest.tables)) {
    let text;
    try {
      text = (await unpack(await readFile(`${folder}/${table}.ndjson.gz`))).toString("utf8");
    } catch {
      throw new Error(`Cadangan rusak: ${table}.ndjson.gz tidak terbaca.`);
    }
    if (digest(text) !== record.sha256) {
      throw new Error(`Cadangan rusak: isi ${table}.ndjson.gz tidak sama dengan saat dibuat.`);
    }
    lines.set(table, splitLines(text));
  }
  return { manifest, lines };
}

/**
 * Kembalikan cadangan ke database yang strukturnya sudah siap. Isinya dibaca
 * ulang dan dibandingkan dengan cadangan sebelum disimpan; satu perbedaan
 * membatalkan semuanya. Tabel atau kolom yang sudah tidak ada di struktur
 * sekarang dilewati dan dilaporkan.
 *
 * @param {Session} session
 * @param {string} folder
 * @param {{ siteTables: string[]; replace?: boolean; dryRun?: boolean; log?: (message: string) => void }} options
 *   `siteTables` = tabel milik situs, yang dikosongkan lebih dulu.
 * @returns {Promise<{ createdAt: string; rows: number; skipped: string[] }>}
 */
export async function restore(
  session,
  folder,
  { siteTables, replace = false, dryRun = false, log = () => {} },
) {
  // Cadangan yang rusak ditolak sebelum database disentuh.
  const saved = await openBackup(folder);
  const work = async () => {
    await session.exec(
      "set local lock_timeout = '10s'; set local statement_timeout = '300s'; set local timezone = 'UTC'",
    );
    const [{ managed }] = await session.query(
      "select to_regclass('openweb.applied') is not null as managed",
    );
    if (!managed) {
      throw new Error("Database ini belum disiapkan. Jalankan npm run db:migrate -- --apply dulu.");
    }
    const { tables } = await readStructure(session);
    await emptyTables(
      session,
      siteTables.filter((table) => tables[table]),
      replace,
    );
    return loadTables(session, saved, siteTables, tables, log);
  };
  return inTransaction(session, work, { keep: !dryRun });
}

async function loadTables(session, { manifest, lines }, siteTables, tables, log) {
  const report = { createdAt: manifest.createdAt, rows: 0, skipped: [] };
  // Tanpa pemicu dan pemeriksaan relasi: isinya sudah pernah sah, dan urutan
  // pengisiannya jadi bebas. Hanya berlaku di transaksi ini.
  await session.exec("set local session_replication_role = replica");
  for (const [table, { columns }] of Object.entries(manifest.tables)) {
    if (!tables[table] || !siteTables.includes(table)) {
      report.skipped.push(table);
      continue;
    }
    const kept = columns.filter((column) => tables[table][column]);
    for (const column of columns) {
      if (!kept.includes(column)) report.skipped.push(`${table}.${column}`);
    }
    await writeRows(session, table, kept, lines.get(table));
    const stored = await readRows(session, table);
    if (!sameRows(lines.get(table), stored, kept)) {
      throw new Error(`Isi tabel ${table} tidak sama dengan cadangan. Semuanya dibatalkan.`);
    }
    report.rows += stored.length;
    log(`${table}: ${stored.length} baris`);
  }
  return report;
}

/** Database baru hanya berisi satu baris pengaturan bawaan; itu boleh diganti. */
async function emptyTables(session, tables, replace) {
  if (!replace) {
    for (const table of tables) {
      if (table === "site_settings") continue;
      const [row] = await session.query(
        `select exists (select 1 from public.${quote(table)}) as filled`,
      );
      if (row.filled) {
        throw new Error(
          `Tabel ${table} sudah berisi data. Pulihkan ke database baru, atau tambahkan --replace untuk menimpanya.`,
        );
      }
    }
  }
  await session.exec(`truncate ${tables.map((table) => `public.${quote(table)}`).join(", ")}`);
}

async function writeRows(session, table, columns, lines) {
  const list = columns.map(quote).join(", ");
  const send = (batch) =>
    session.query(
      `insert into public.${quote(table)} (${list})
       select ${list} from json_populate_recordset(null::public.${quote(table)}, $1::json)`,
      [`[${batch.join(",")}]`],
    );
  let batch = [];
  let characters = 0;
  for (const line of lines) {
    if (batch.length === BATCH_ROWS || (batch.length > 0 && characters + line.length > BATCH_CHARACTERS)) {
      await send(batch);
      batch = [];
      characters = 0;
    }
    batch.push(line);
    characters += line.length;
  }
  if (batch.length > 0) await send(batch);
}

/** Bandingkan dua kumpulan baris pada kolom tertentu, tanpa memandang urutannya. */
function sameRows(expected, actual, columns) {
  if (expected.length !== actual.length) return false;
  const comparable = (line) => {
    const row = JSON.parse(line);
    return JSON.stringify(columns.map((column) => row[column]));
  };
  const [left, right] = [expected, actual].map((rows) => rows.map(comparable).sort());
  return left.every((row, index) => row === right[index]);
}
