import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Locally the database tests use .env.local; in CI DATABASE_URL comes from the workflow.
if (!process.env.DATABASE_URL && existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Database tests create and migrate a fresh database; a remote host can be slow.
    testTimeout: 60_000,
    // One file at a time keeps the number of open connections low on hosted databases.
    fileParallelism: false,
    hookTimeout: 120_000,
  },
});
