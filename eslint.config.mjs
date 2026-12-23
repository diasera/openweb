import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const DATABASE = {
  name: "@/lib/db",
  importNames: ["readDb", "writeDb"],
  message: "Tulis kuerinya di src/lib/store (perubahan) atau src/lib/{data,admin}/sql (bacaan).",
};
const STORAGE = {
  name: "@supabase/storage-js",
  message: "Pakai fungsi di src/lib/storage.",
};
const onlyFrom = (files, paths) => ({
  files,
  rules: { "no-restricted-imports": ["error", { paths }] },
});

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        // Kode yang baru diunduh saat dipakai bisa gagal diunduh. Lewat satu pintu,
        // halamannya tetap utuh dan alasannya bisa dibaca pengguna.
        {
          selector:
            "CallExpression[callee.name='dynamic']:not(CallExpression[callee.name='onDemand'] CallExpression)",
          message: "Bungkus dengan onDemand dari @/components/ui/on-demand.",
        },
        {
          selector: "AwaitExpression > ImportExpression",
          message: "Pakai loadOnDemand dari @/lib/utils/on-demand.",
        },
        // React mengosongkan currentTarget begitu penanganan peristiwanya selesai, sedangkan
        // fungsi pembaru state bisa dijalankan sesudahnya. Halamannya rusak saat diketik.
        {
          selector:
            "CallExpression[callee.name=/^set[A-Z]/] > ArrowFunctionExpression MemberExpression[property.name='currentTarget']",
          message: "Pakai event.target, atau simpan nilainya sebelum memanggil pembaru state.",
        },
      ],
    },
  },
  // Hanya lapisannya sendiri yang memegang sambungan database dan kunci
  // penyimpanan; bagian lain memanggil fungsinya.
  onlyFrom(["src/**/*.{ts,tsx}"], [DATABASE, STORAGE]),
  onlyFrom(["src/lib/{db,store}/**", "src/lib/{admin,data}/sql/**"], [STORAGE]),
  onlyFrom(["src/lib/storage/**"], [DATABASE]),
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
