import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    // shared はビルドせず TypeScript のまま読み込む
    conditions: ["source"],
  },
  server: {
    port: 5173,
  },
  build: {
    target: "es2022",
    // Babylon.js は大きいので警告の基準を上げる
    chunkSizeWarningLimit: 2000,
  },
});
