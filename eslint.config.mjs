import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    // Kode yang baru diunduh saat dipakai bisa gagal diunduh. Lewat satu pintu,
    // halamannya tetap utuh dan alasannya bisa dibaca pengguna.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name='dynamic']:not(CallExpression[callee.name='onDemand'] CallExpression)",
          message: "Bungkus dengan onDemand dari @/components/ui/on-demand.",
        },
        {
          selector: "AwaitExpression > ImportExpression",
          message: "Pakai loadOnDemand dari @/lib/utils/on-demand.",
        },
      ],
    },
  },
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
