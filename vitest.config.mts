import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": `${rootDir}src`,
      "server-only": `${rootDir}tests/mocks/server-only.ts`,
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/database/**/*.test.ts"],
    // PostgreSQL di memori butuh beberapa detik untuk menyala.
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
