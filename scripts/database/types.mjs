/**
 * Mengubah struktur database menjadi tipe TypeScript untuk Kysely. Hasilnya
 * selalu dibuat ulang dari migrasi, jadi tidak pernah ketinggalan dari
 * databasenya seperti tipe yang ditulis tangan.
 */

const HEADER = `// Dibuat oleh \`npm run db:types\` dari folder database/. Jangan diubah dengan tangan.
`;

/** Kolom yang artinya lebih sempit daripada tipe databasenya. */
const MEANINGS = {
  "admins.permissions": "FeaturePermissions",
  "comments.device": "DeviceInfo",
  "content_reactions.emoji": "ReactionKey",
  "messages.device": "DeviceInfo",
  "site_settings.content_labels": "ContentLabels",
  "site_settings.nav_tab": "AppTabSlot",
  "site_settings.site_type": "SiteType",
  "site_settings.social": "SocialLinks",
  "site_settings.theme": "ThemeTokens",
  "visitors.device": "DeviceInfo",
};
const FROM_REACTIONS = new Set(["ReactionKey"]);

const SCALARS = {
  bigint: "number",
  boolean: "boolean",
  integer: "number",
  jsonb: "unknown",
  smallint: "number",
  text: "string",
  "timestamp with time zone": "string",
  uuid: "string",
};

const pascal = (name) =>
  name.replace(/(^|_)([a-z])/g, (_, __, letter) => letter.toUpperCase());

/**
 * @param {import("./catalog.mjs").Structure} structure
 * @returns {string}
 */
export function renderTypes(structure) {
  const used = new Set();
  const tables = Object.entries(structure.tables).map(([table, columns]) => {
    const lines = Object.entries(columns).map(([column, shape]) => {
      const meaning = MEANINGS[`${table}.${column}`];
      if (meaning) used.add(meaning);
      return `  ${column}: ${columnType(shape, structure.enums, meaning)};`;
    });
    return `export interface ${pascal(table)}Table {\n${lines.join("\n")}\n}`;
  });
  const enums = Object.entries(structure.enums).map(
    ([name, labels]) =>
      `export type ${pascal(name)} = ${labels.map((label) => JSON.stringify(label)).join(" | ")};`,
  );
  const index = Object.keys(structure.tables).map((table) => `  ${table}: ${pascal(table)}Table;`);
  const names = [...used].sort();
  const imports = [
    'import type { ColumnType, Generated } from "kysely";',
    importLine(names.filter((name) => FROM_REACTIONS.has(name)), "@/lib/reactions"),
    importLine(names.filter((name) => !FROM_REACTIONS.has(name)), "./column-types"),
  ].filter(Boolean);

  return `${HEADER}${imports.join("\n")}

/** Kolom jsonb: dibaca sebagai objek, ditulis sebagai teks JSON. */
type Json<Value, Written = string> = ColumnType<Value, Written, Written>;

${enums.join("\n")}

${tables.join("\n\n")}

/** Seluruh tabel, dipakai sebagai parameter \`Kysely<DatabaseSchema>\`. */
export interface DatabaseSchema {
${index.join("\n")}
}
`;
}

function importLine(names, from) {
  if (names.length === 0) return "";
  const line = `import type { ${names.join(", ")} } from "${from}";`;
  return line.length <= 100
    ? line
    : `import type {\n${names.map((name) => `  ${name},`).join("\n")}\n} from "${from}";`;
}

function columnType({ type, nullable, hasDefault }, enums, meaning) {
  const array = type.endsWith("[]");
  const base = array ? type.slice(0, -2) : type;
  const known = SCALARS[base] ?? (enums[base] ? pascal(base) : null);
  if (!known) throw new Error(`Tipe kolom ${type} belum dikenali scripts/database/types.mjs.`);

  if (base === "jsonb") {
    // `unknown` sudah mencakup null.
    const value = meaning && nullable ? `${meaning} | null` : (meaning ?? "unknown");
    const written = ["string", nullable && "null", (nullable || hasDefault) && "undefined"]
      .filter(Boolean)
      .join(" | ");
    return written === "string" ? `Json<${value}>` : `Json<${value}, ${written}>`;
  }
  const value = `${meaning ?? known}${array ? "[]" : ""}${nullable ? " | null" : ""}`;
  return hasDefault ? `Generated<${value}>` : value;
}
