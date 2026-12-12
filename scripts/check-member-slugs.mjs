import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const read = (path) => readFile(resolve(root, path), "utf8");

function transpiledModuleUrl(source, fileName) {
  const output = ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
}

function extractManagedSlugs(paths) {
  assert(
    Array.isArray(paths) && paths.length > 0,
    "ADMIN_MANAGED_PATHS kosong atau bukan array.",
  );
  const segments = paths.map((path) => {
    assert(
      typeof path === "string" && /^\/profil\/[a-z0-9-]+$/.test(path),
      `Format ADMIN_MANAGED_PATHS tidak valid: ${String(path)}`,
    );
    return path.slice("/profil/".length);
  });
  return [...new Set(segments)].sort();
}

function sqlFunction(source, name) {
  const pattern = new RegExp(
    `create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\b[\\s\\S]*?\\$\\$;`,
    "i",
  );
  const match = source.match(pattern);
  assert(match, `Fungsi SQL ${name} tidak ditemukan.`);
  return match[0].replace(/\s+/g, " ").trim().toLowerCase();
}

function sqlReservedSlugs(source) {
  const fn = sqlFunction(source, "member_reserved_slugs");
  const array = fn.match(/select array\[([\s\S]*?)\]::text\[\]/);
  assert(array, "Array reserved slug SQL tidak ditemukan.");
  return [...array[1].matchAll(/'([^']+)'/g)]
    .map((match) => match[1])
    .sort();
}

const [adminRoutesSource, utilitySource, memberSource, schema] =
  await Promise.all([
    read("src/lib/navigation/admin-routes.ts"),
    read("src/lib/utils/slug.ts"),
    read("src/lib/members/slug.ts"),
    read("supabase/schema.sql"),
  ]);

const testableAdminRoutesSource = adminRoutesSource.replace(
  /^import type .*\r?\n/gm,
  "",
);
assert(
  !testableAdminRoutesSource.includes('"@/lib/'),
  "Import alias @/lib di src/lib/navigation/admin-routes.ts belum diganti untuk pengujian.",
);
const adminRoutesModule = await import(
  transpiledModuleUrl(
    testableAdminRoutesSource,
    "src/lib/navigation/admin-routes.ts",
  )
);

const reserved = extractManagedSlugs(adminRoutesModule.ADMIN_MANAGED_PATHS);
assert(reserved.includes("login"), "Slug terpesan wajib mencakup login.");
assert(reserved.includes("setup"), "Slug terpesan wajib mencakup setup.");
assert(
  reserved.includes("ringkasan"),
  "Slug terpesan wajib mencakup alias lama ringkasan.",
);
assert.deepEqual(
  sqlReservedSlugs(schema),
  reserved,
  "Reserved slug schema drift.",
);

for (const name of [
  "member_slug_base",
  "member_reserved_slugs",
  "member_slug_is_reserved",
  "reconcile_member_slugs",
]) {
  sqlFunction(schema, name);
}

const utilityUrl = transpiledModuleUrl(utilitySource, "src/lib/utils/slug.ts");
const testableMemberSource = memberSource
  .replace(/^import type .*\r?\n/, "")
  .replace(
    /import \{ ADMIN_MANAGED_PATHS \} from "@\/lib\/constants";\r?\n/,
    `const ADMIN_MANAGED_PATHS = ${JSON.stringify(
      adminRoutesModule.ADMIN_MANAGED_PATHS,
    )};\n`,
  )
  .replace(
    /import \{([^}]*)\} from "@\/lib\/utils\/slug";\r?\n/,
    (_match, names) => `import {${names}} from "${utilityUrl}";\n`,
  );
assert(
  !testableMemberSource.includes('"@/lib/'),
  "Import alias @/lib di src/lib/members/slug.ts belum diganti untuk pengujian.",
);
const memberModule = await import(
  transpiledModuleUrl(testableMemberSource, "src/lib/members/slug.ts")
);

const used = [];
const allocated = ["Dimas", "Dimas", "Dimas 2"].map((name) => {
  const slug = memberModule.nextAvailableMemberSlug(name, used);
  used.push(slug);
  return slug;
});
assert.deepEqual(allocated, ["dimas", "dimas-2", "dimas-2-2"]);
assert.equal(memberModule.nextAvailableMemberSlug("Admin", []), "admin-2");
assert.equal(memberModule.nextAvailableMemberSlug("Login", []), "login-2");
assert.equal(memberModule.nextAvailableMemberSlug("Setup", []), "setup-2");
assert.equal(
  memberModule.nextAvailableMemberSlug("Ringkasan", []),
  "ringkasan-2",
);
assert.equal(memberModule.slugifyMemberName("  Dímás  "), "dimas");
assert.equal(memberModule.slugifyMemberName("山田"), "member");
assert.equal(
  memberModule.ensureMemberSlugs([{ name: "Nama Baru", slug: "slug-stabil" }])[0]
    .slug,
  "slug-stabil",
);
// Simpan ulang tanpa ganti nama: slug saat ini tetap meski varian pendek kosong.
assert.equal(memberModule.nextAvailableMemberSlug("Dimas", [], "dimas-2"), "dimas-2");
assert.equal(memberModule.nextAvailableMemberSlug("Dimas", ["dimas-2"], "dimas-2"), "dimas");
assert.equal(memberModule.nextAvailableMemberSlug("Budi", [], "dimas-2"), "budi");

console.log(
  `Member slug contract OK: ${reserved.length} reserved routes, ${allocated.length + 10} fixtures.`,
);
