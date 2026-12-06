import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { HILLS_CX, HILLS_CZ, HILLS_OUTER_R } from "@mmorpg/shared";
import { type Placement, placeAll, seededRandom } from "../decor/thin";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { cellHash, fieldOfCell, fromGrid, toGrid } from "./fields";
import { FIELDS, HILLS_COLORS as C } from "./hillsConfig";

/** 作物の畝の1区切り（低く長い株の列。上に穂のふくらみ）。足元が y=0、長さは x の向き */
function cropRow(scene: Scene, color: string, top: string, name: string): Mesh {
  const L = FIELDS.rowSegment;
  const body = paint(CreateBox(`${name}-b`, { width: L, height: 0.4, depth: 0.55 }, scene), color);
  body.position.y = 0.2;
  const parts = [body];
  for (let k = 0; k < 4; k++) {
    const ear = paint(CreateSphere(`${name}-e${k}`, { diameter: 0.7, segments: 3 }, scene), top);
    ear.scaling.set(L / 4 / 0.7, 0.55, 0.9);
    ear.position.set(-L / 2 + (k + 0.5) * (L / 4), 0.45, 0);
    parts.push(ear);
  }
  return bakeTemplate(scene, name, parts);
}

/** 石垣の1区切り（低い石積み）。足元が y=0、長さは x の向き */
function wallPiece(scene: Scene): Mesh {
  const base = paint(CreateBox("wall-b", { width: FIELDS.wallSegment, height: 0.8, depth: 0.7 }, scene), C.wall);
  base.position.y = 0.2;
  const top = paint(CreateBox("wall-t", { width: FIELDS.wallSegment * 0.96, height: 0.25, depth: 0.55 }, scene), C.wallDark);
  top.position.y = 0.72;
  return bakeTemplate(scene, "stoneWall", [base, top]);
}

/**
 * 風車の丘の畑に、麦の畝と石垣を置く（見た目だけ。当たり判定はない）。
 * 畑の場所は地面の色と同じ決まり（fields.ts）。quality（0〜1）で畝の数を減らし、0 なら置かない
 */
export function createFieldDecor(scene: Scene, terrain: Terrain, quality: number): void {
  if (quality <= 0) return;
  const rand = seededRandom(20240715);
  const wheat: Placement[][] = [[], []];
  const walls: Placement[] = [];
  const p = FIELDS.path / 2;
  // 丘の区間を囲む範囲の区画を、格子の座標で調べる
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([sx, sz]) => toGrid(HILLS_CX + sx! * HILLS_OUTER_R, HILLS_CZ + sz! * HILLS_OUTER_R));
  const iMin = Math.floor(Math.min(...corners.map((c) => c[0])) / FIELDS.cellW);
  const iMax = Math.ceil(Math.max(...corners.map((c) => c[0])) / FIELDS.cellW);
  const jMin = Math.floor(Math.min(...corners.map((c) => c[1])) / FIELDS.cellD);
  const jMax = Math.ceil(Math.max(...corners.map((c) => c[1])) / FIELDS.cellD);
  // 畝の間隔（m）。quality が低いほど間をあける
  const rowGap = FIELDS.rowGap / Math.min(1, quality);

  for (let i = iMin; i <= iMax; i++) {
    for (let j = jMin; j <= jMax; j++) {
      const cell = fieldOfCell(i, j);
      if (!cell) continue;
      // 麦の畝（黄金色と青い麦の畑だけ）。区画の長い辺の向きに並べる
      if (cell.crop <= 1) {
        const segs = Math.floor((FIELDS.cellW - 2 * p - 2) / FIELDS.rowSegment);
        for (let v = j * FIELDS.cellD + p + 1.2; v < (j + 1) * FIELDS.cellD - p - 0.8; v += rowGap) {
          for (let k = 0; k < segs; k++) {
            const u = i * FIELDS.cellW + p + 1 + (k + 0.5) * FIELDS.rowSegment;
            const [x, z] = fromGrid(u, v);
            const yaw = -FIELDS.angle;
            wheat[cell.crop]!.push({ x, y: terrain.standHeight(x, z) - 0.2, z, yaw, sx: 1, sy: 0.85 + rand() * 0.3, sz: 1 });
          }
        }
      }
      // 石垣（区画の南の辺と西の辺に、ときどき）
      const edges: Array<[number, number, number, number, number]> = [];
      if (cellHash(i, j, 3) < FIELDS.wallChance) edges.push([i * FIELDS.cellW, j * FIELDS.cellD, 1, 0, FIELDS.cellW]);
      if (cellHash(i, j, 4) < FIELDS.wallChance * 0.7) edges.push([i * FIELDS.cellW, j * FIELDS.cellD, 0, 1, FIELDS.cellD]);
      for (const [u0, v0, du, dv, len] of edges) {
        const n = Math.floor(len / FIELDS.wallSegment);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) * FIELDS.wallSegment;
          const [x, z] = fromGrid(u0 + du * t, v0 + dv * t);
          // 長さの向き（格子の u または v の向き）に合わせて回す
          const yaw = -FIELDS.angle + (dv ? -Math.PI / 2 : 0);
          walls.push({ x, y: terrain.standHeight(x, z) - 0.15, z, yaw, sx: 1, sy: 0.85 + rand() * 0.3, sz: 1 });
        }
      }
    }
  }
  placeAll(cropRow(scene, C.wheatDark, C.wheat, "wheatGold"), wheat[0]!);
  placeAll(cropRow(scene, C.greenCropDark, C.greenCrop, "wheatGreen"), wheat[1]!);
  placeAll(wallPiece(scene), walls);
}
