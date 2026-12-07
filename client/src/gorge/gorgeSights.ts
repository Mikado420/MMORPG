import type { Scene } from "@babylonjs/core/scene";
import { colToWorld, rowToWorld } from "@mmorpg/shared";
import { Parts } from "../town/parts";
import type { TownLabel } from "../town/buildingMesh";
import type { Terrain } from "../terrain/terrain";
import { GORGE_COLORS as C } from "./gorgeConfig";

/** 見どころの位置（マスの番号。列, 行）。地形図スクリプトの渓谷の東の高台と、そこへ登る坂 */
export const GORGE_SIGHTS = {
  /** 天空の展望台：谷と大滝を見渡す、せり出した木の台 */
  lookout: [935, 150] as const,
  /** 崩れた見張り台：坂の途中の、崩れかけた石と木の塔 */
  watchtower: [850, 322] as const,
};

/** 天空の展望台：丸い木の台に手すりと旗、望遠鏡の台（足元が y=0） */
function lookout(scene: Scene): Parts {
  const p = new Parts(scene);
  p.cyl(C.stone, 9.6, 10.4, 1.2, 0, 0.6, 0, 12);
  p.cyl(C.wood, 9, 9, 0.3, 0, 1.35, 0, 12);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    // 手すりの柱（入口の南側は空ける）
    if (k === 6) continue;
    p.box(C.woodDark, 0.25, 1.2, 0.25, Math.sin(a) * 4.4, 2.1, Math.cos(a) * 4.4);
  }
  p.cyl(C.rope, 8.8, 8.8, 0.12, 0, 2.5, 0, 12).scaling.y = 1;
  p.cyl(C.woodDark, 0.25, 0.3, 7, -3.4, 4.5, -3.4, 6);
  p.box(C.glassFlag, 2.2, 1.2, 0.08, -2.3, 7.4, -3.4);
  p.cyl(C.woodDark, 0.15, 0.25, 1.2, 1.5, 2.2, 1.5, 6);
  p.cyl(C.stone, 0.35, 0.35, 1.3, 1.5, 3.2, 1.9, 8).rotation.x = Math.PI / 2 - 0.5;
  return p;
}

/** 崩れた見張り台：半分だけ残った石の塔と、傾いた木の足場、落ちた丸太 */
function watchtower(scene: Scene): Parts {
  const p = new Parts(scene);
  p.cyl(C.stone, 4.8, 5.6, 5, 0, 2.5, 0, 8);
  p.cyl(C.stone, 3.6, 4.4, 2.2, 0.2, 5.9, 0.1, 8).rotation.z = 0.12;
  p.box(C.stone, 2.4, 1.4, 1.6, 3.4, 0.7, 1.6, 0.5, 0.1);
  p.box(C.stone, 1.8, 1.0, 1.4, -3.6, 0.5, -1.2, 0.2, -0.15);
  p.box(C.wood, 0.5, 6.4, 0.5, 2.6, 3.3, -1.8, 0, 0.35);
  p.box(C.woodDark, 0.5, 5, 0.5, -2.8, 2.5, 2, 0, -0.5);
  p.box(C.wood, 4.2, 0.3, 1.6, 0.2, 6.9, 0, 0.2, 0.18);
  p.cyl(C.wood, 0.55, 0.55, 4.2, 4.6, 0.3, -2.6, 6).rotation.z = Math.PI / 2;
  p.box(C.glassFlag, 1.3, 0.8, 0.06, 0.9, 6.4, 1.1, 0.5, 0.3);
  return p;
}

/** 渓谷の見どころ（展望台・見張り台）を置き、名前を出す場所を返す */
export function createGorgeSights(scene: Scene, terrain: Terrain): TownLabel[] {
  const labels: TownLabel[] = [];
  const place = (parts: Parts, name: string, cell: readonly [number, number], id: string, yaw: number, labelY: number): void => {
    const x = colToWorld(cell[0]);
    const z = rowToWorld(cell[1]);
    const mesh = parts.build(id);
    // 足元は、まわりの低い所に合わせる（土台で坂を埋める）
    const ground = Math.min(terrain.standHeight(x - 4, z - 4), terrain.standHeight(x + 4, z - 4), terrain.standHeight(x - 4, z + 4), terrain.standHeight(x + 4, z + 4));
    mesh.position.set(x, ground - 0.4, z);
    mesh.rotation.y = yaw;
    mesh.freezeWorldMatrix();
    labels.push({ id, name, x, z, y: terrain.standHeight(x, z) + labelY });
  };
  place(lookout(scene), "天空の展望台", GORGE_SIGHTS.lookout, "gorge-lookout", 0, 9);
  place(watchtower(scene), "崩れた見張り台", GORGE_SIGHTS.watchtower, "gorge-watchtower", 0.6, 9.5);
  return labels;
}
