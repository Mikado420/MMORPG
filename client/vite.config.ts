import { defineConfig } from "vite";

// GitHub Pages ではリポジトリ名のパス（例：/MMORPG/）で公開される。
// 公開用ビルドでは環境変数 VITE_BASE で指定し、ふだんは "/" を使う
export default defineConfig({
  base: process.env.VITE_BASE ?? "/",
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
