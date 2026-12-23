/**
 * Membaca bentuk dan sidik isi database lewat sesi mana pun yang punya
 * `query(sql, params)` (server sungguhan maupun database uji).
 *
 * @typedef {{ query: (sql: string, params?: unknown[]) => Promise<any[]>; exec: (sql: string) => Promise<unknown> }} Session
 * @typedef {{ type: string; nullable: boolean; hasDefault: boolean }} ColumnShape
 * @typedef {{ enums: Record<string, string[]>; tables: Record<string, Record<string, ColumnShape>> }} Structure
 */

/** Nama tabel atau kolom yang aman disisipkan ke SQL. */
export const quote = (name) => `"${name.replaceAll('"', '""')}"`;

/**
 * Tabel, kolom, dan enum di skema `public`.
 *
 * @param {Session} session
 * @returns {Promise<Structure>}
 */
export async function readStructure(session) {
  const columns = await session.query(`
    select c.relname as table_name, a.attname as column_name,
      format_type(a.atttypid, a.atttypmod) as type,
      not a.attnotnull as nullable,
      (a.atthasdef or a.attidentity <> '') as has_default
    from pg_catalog.pg_class c
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    order by c.relname, a.attname
  `);
  const labels = await session.query(`
    select t.typname as enum_name, e.enumlabel as label
    from pg_catalog.pg_enum e
    join pg_catalog.pg_type t on t.oid = e.enumtypid
    where t.typnamespace = 'public'::regnamespace
    order by t.typname, e.enumsortorder
  `);
  /** @type {Structure} */
  const structure = { enums: {}, tables: {} };
  for (const { enum_name, label } of labels) (structure.enums[enum_name] ??= []).push(label);
  for (const row of columns) {
    (structure.tables[row.table_name] ??= {})[row.column_name] = {
      type: row.type.replace(/^public\./, ""),
      nullable: row.nullable,
      hasDefault: row.has_default,
    };
  }
  return structure;
}

/**
 * Perbedaan yang membuat kode situs salah membaca database. Tabel atau kolom
 * tambahan milik pemilik situs dibiarkan.
 *
 * @param {Structure} expected
 * @param {Structure} actual
 * @returns {string[]}
 */
export function structureProblems(expected, actual) {
  const problems = [];
  for (const [name, labels] of Object.entries(expected.enums)) {
    const missing = labels.filter((label) => !actual.enums[name]?.includes(label));
    if (missing.length > 0) problems.push(`tipe ${name} tidak punya nilai ${missing.join(", ")}`);
  }
  for (const [table, columns] of Object.entries(expected.tables)) {
    if (!actual.tables[table]) {
      problems.push(`tabel ${table} tidak ada`);
      continue;
    }
    for (const [column, shape] of Object.entries(columns)) {
      const found = actual.tables[table][column];
      if (!found) problems.push(`kolom ${table}.${column} tidak ada`);
      else if (found.type !== shape.type) {
        problems.push(`kolom ${table}.${column} bertipe ${found.type}, seharusnya ${shape.type}`);
      } else if (found.nullable && !shape.nullable) {
        problems.push(`kolom ${table}.${column} masih boleh kosong`);
      } else if (shape.hasDefault && !found.hasDefault) {
        problems.push(`kolom ${table}.${column} tidak punya nilai bawaan`);
      }
    }
  }
  return problems;
}

/**
 * Tabel yang belum memakai row level security. Supabase memberi Data API hak
 * atas tabel baru secara bawaan, jadi tabel seperti ini bisa dibaca siapa saja.
 *
 * @param {Session} session
 * @returns {Promise<string[]>}
 */
export async function readUnprotectedTables(session) {
  const rows = await session.query(`
    select relname as name from pg_catalog.pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity
    order by relname
  `);
  return rows.map((row) => row.name);
}

/**
 * Sidik isi: jumlah baris dan ringkasan seluruh nilai kolom yang diminta, tidak
 * bergantung pada urutan baris maupun zona waktu server. Semuanya dalam satu
 * kueri karena server database bisa berada di benua lain. Wajib dipanggil di
 * dalam transaksi.
 *
 * @param {Session} session
 * @param {Record<string, { table: string; columns: string[] }>} parts
 * @returns {Promise<Record<string, { rows: number; digest: string }>>}
 */
export async function fingerprint(session, parts) {
  const queries = Object.values(parts).map(({ table, columns }, index) => {
    const values = columns.map((column) => `coalesce(${quote(column)}::text, '\\N')`).join(", ");
    return `
      select ${index} as part, count(*)::int as rows,
        md5(coalesce(string_agg(line, '' order by line), '')) as digest
      from (select md5(concat_ws(E'\\x1f', ${values})) as line from public.${quote(table)}) as lines`;
  });
  await session.exec("set local timezone = 'UTC'");
  const rows = await session.query(queries.join(" union all "));
  const names = Object.keys(parts);
  return Object.fromEntries(rows.map((row) => [names[row.part], { rows: row.rows, digest: row.digest }]));
}
