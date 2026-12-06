import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // wrangler で Worker をローカルに起動するため、時間に余裕を持たせる
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
