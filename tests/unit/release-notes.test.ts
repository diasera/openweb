import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { releaseNotes } from "../../scripts/release-notes.mjs";

const CHANGELOG = `# Changelog

## [Unreleased]

- Belum dirilis.

## [2.1.0] - 2027-01-02

### Ditambahkan

- Fitur baru. Lihat [penjelasannya](./docs/ARCHITECTURE.md#8-database) atau [situsnya](https://contoh.id).

## [2.0.0] - 2026-12-30

- Versi sebelumnya.
`;
const release = { tag: "v2.1.0", version: "2.1.0", repository: "pemilik/situs" };

describe("catatan rilis", () => {
  it("hanya isi versi itu, dengan tautan yang tetap terbuka dari halaman rilis", () => {
    expect(releaseNotes(CHANGELOG, release)).toBe(
      "### Ditambahkan\n\n- Fitur baru. Lihat [penjelasannya](https://github.com/pemilik/situs/blob/v2.1.0/docs/ARCHITECTURE.md#8-database) atau [situsnya](https://contoh.id).\n",
    );
  });

  it("tag yang berbeda dari package.json, atau versi tanpa catatan, menghentikan rilisnya", () => {
    expect(() => releaseNotes(CHANGELOG, { ...release, tag: "v2.1.1" })).toThrow(/package\.json/);
    expect(() => releaseNotes(CHANGELOG, { ...release, tag: "v3.0.0", version: "3.0.0" })).toThrow(
      /CHANGELOG\.md/,
    );
  });

  it("versi yang sedang berlaku punya catatan", () => {
    const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
    const notes = releaseNotes(readFileSync("CHANGELOG.md", "utf8"), { ...release, tag: `v${version}`, version });
    expect(notes.length).toBeGreaterThan(100);
    expect(notes).not.toMatch(/^## /m);
  });
});
