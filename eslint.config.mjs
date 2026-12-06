import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  // Abaikan artefak build, deklarasi bawaan Next.js, direktori konfigurasi tersembunyi, dan folder referensi lokal.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".*/**",
    "playwright-report/**",
    "test-results/**",
    "Liquid Glass Artifact/**",
  ]),
]);
