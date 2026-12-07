import type { Scene } from "@babylonjs/core/scene";
import { HARBOR_X, HARBOR_Z } from "@mmorpg/shared";
import type { Terrain } from "../terrain/terrain";
import { Parts } from "./parts";

/** 王都の港の見た目：南の砂浜から海へ伸びる木の桟橋と、つないだ小舟（港の船頭はこの陸の端に立つ） */
const HARBOR_LOOK = { deck: "#9C7A4E", post: "#6A4E30", hull: "#7A5232", sail: "#F2EAD6", length: 16, width: 3, deckY: 1.4 } as const;

export function createHarbor(scene: Scene, terrain: Terrain): void {
  const p = new Parts(scene);
  const L = HARBOR_LOOK;
  const x = HARBOR_X - 3;
  const z0 = HARBOR_Z - 1;
  const y = Math.max(terrain.standHeight(x, z0), 0) + L.deckY - 1;
  // 桟橋の板と、海に立つ杭
  p.box(L.deck, L.width, 0.25, L.length, x, y, z0 - L.length / 2);
  for (let i = 0; i <= 4; i++) {
    const z = z0 - (i / 4) * L.length;
    for (const s of [-1, 1]) p.cyl(L.post, 0.3, 0.35, 4, x + s * (L.width / 2), y - 1.8, z, 6);
  }
  // 桟橋の先につないだ小舟（帆は畳んである）
  const bx = x + L.width / 2 + 1.6;
  const bz = z0 - L.length + 3;
  p.box(L.hull, 2.2, 0.8, 5.5, bx, 0.25, bz);
  p.cyl(L.post, 0.15, 0.18, 4.2, bx, 2.5, bz + 0.6, 6);
  p.box(L.sail, 0.35, 0.5, 2.6, bx, 1.2, bz + 0.6);
  p.build("harborPier").freezeWorldMatrix();
}
