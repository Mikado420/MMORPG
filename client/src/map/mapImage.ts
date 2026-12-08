import { HEIGHTMAP_CELL_M, HEIGHTMAP_SIZE, LAKE_LEVEL, WORLD_HALF_SIZE, cellHeight, colToWorld, isLakeCell, rowToWorld } from "@mmorpg/shared";
import { groundColor } from "../terrain/colors";
import { MAP_COLORS, MAP_IMAGE_STEP } from "./mapConfig";

/** 地図の元の絵の、1辺のマス数 */
export const MAP_IMAGE_PX = Math.floor(HEIGHTMAP_SIZE / MAP_IMAGE_STEP);

/** 大陸全体の上からの絵の、1m あたりの画素数 */
export const MAP_PX_PER_M = MAP_IMAGE_PX / (WORLD_HALF_SIZE * 2);

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** 世界の位置（m）を、地図の元の絵の画素の位置に直す（北が上） */
export function worldToMapPx(x: number, z: number): { px: number; py: number } {
  return { px: (x + WORLD_HALF_SIZE) * MAP_PX_PER_M, py: (WORLD_HALF_SIZE - z) * MAP_PX_PER_M };
}

/**
 * 起動時に、高さのデータから大陸全体の上からの絵を作る（地形の色は画面の地面と同じ式）。
 * 海と湖は青、陸は地面の色。北が上
 */
export function buildMapImage(heights: Float32Array): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = MAP_IMAGE_PX;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(MAP_IMAGE_PX, MAP_IMAGE_PX);
  const sea = rgb(MAP_COLORS.sea);
  const deep = rgb(MAP_COLORS.seaDeep);
  const lake = rgb(MAP_COLORS.lake);
  for (let py = 0; py < MAP_IMAGE_PX; py++) {
    for (let px = 0; px < MAP_IMAGE_PX; px++) {
      const col = px * MAP_IMAGE_STEP;
      const row = py * MAP_IMAGE_STEP;
      const h = cellHeight(heights, col, row);
      let c: [number, number, number];
      if (isLakeCell(col, row) && h < LAKE_LEVEL) c = lake;
      else if (h <= 0) {
        const k = Math.min(1, -h / 30);
        c = [sea[0] + (deep[0] - sea[0]) * k, sea[1] + (deep[1] - sea[1]) * k, sea[2] + (deep[2] - sea[2]) * k];
      } else {
        const dx = cellHeight(heights, col + 1, row) - cellHeight(heights, col - 1, row);
        const dz = cellHeight(heights, col, row + 1) - cellHeight(heights, col, row - 1);
        const normalY = 1 / Math.hypot(1, dx / (2 * HEIGHTMAP_CELL_M), dz / (2 * HEIGHTMAP_CELL_M));
        const g = groundColor(h, normalY, colToWorld(col), rowToWorld(row));
        // 斜めから見た明るさで、丘や谷のふくらみを少し出す
        const shade = 0.85 + 0.3 * Math.max(-1, Math.min(1, (dx - dz) / 40));
        c = [g[0] * 255 * shade, g[1] * 255 * shade, g[2] * 255 * shade];
      }
      const i = (py * MAP_IMAGE_PX + px) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
