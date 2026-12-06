import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // shared はビルドせず TypeScript のまま読み込む
    conditions: ["source"],
  },
  ssr: {
    resolve: {
      conditions: ["source"],
    },
  },
  test: {
    testTimeout: 15000,
  },
});
