import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/**
 * Catatan satu versi dari CHANGELOG.md, untuk halaman rilis GitHub.
 *
 * @param {string} changelog
 * @param {{ tag: string; version: string; repository: string }} release
 *   `version` = isi package.json, `repository` = "pemilik/nama"
 */
export function releaseNotes(changelog, { tag, version, repository }) {
  if (tag !== `v${version}`) {
    throw new Error(`Tag ${tag} berbeda dari versi di package.json, ${version}.`);
  }
  const section = changelog.split(/^## /m).find((text) => text.startsWith(`[${version}]`));
  if (!section) throw new Error(`CHANGELOG.md belum memuat catatan versi ${version}.`);
  const notes = section.slice(section.indexOf("\n")).trim();
  // Halaman rilis tidak mengenal alamat relatif.
  return `${notes.replaceAll("](./", `](https://github.com/${repository}/blob/${tag}/`)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [changelog, manifest] = await Promise.all(
    ["CHANGELOG.md", "package.json"].map((file) => readFile(file, "utf8")),
  );
  process.stdout.write(
    releaseNotes(changelog, {
      tag: process.argv[2] ?? "",
      version: JSON.parse(manifest).version,
      repository: process.env.GITHUB_REPOSITORY ?? "diasera/openweb",
    }),
  );
}
