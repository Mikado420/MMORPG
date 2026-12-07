import type { Scene } from "@babylonjs/core/scene";
import { ARENA, PILLARS, PILLAR_RADIUS } from "@mmorpg/shared";
import { Parts, pick } from "../town/parts";
import { GUARDIAN_PROPS as C } from "./guardianConfig";

/**
 * 守護獣の戦いの場の動かない小物：苔むした石の柱4本（光る苔と結晶）、広場の縁の光る苔、床の輪の模様。
 * quality（?deco=）で縁の苔を減らせる。まとめて描く回数を減らす
 */
export function createGuardianArena(scene: Scene, quality: number): void {
  const stone = new Parts(scene);
  const glow = new Parts(scene);
  const h = C.pillarHeight;
  for (const [i, p] of PILLARS.entries()) {
    const d = PILLAR_RADIUS * 2;
    // 台座・柱・柱頭
    stone.cyl(C.pillarDark, d + 0.8, d + 1.0, 0.6, p.x, 0.3, p.z, 8);
    stone.cyl(C.pillar, d * 0.92, d, h, p.x, h / 2, p.z, 8);
    stone.cyl(C.pillarDark, d + 0.6, d * 0.95, 0.7, p.x, h + 0.35, p.z, 8);
    // 柱に巻きつく苔
    stone.sphere(C.moss, d * 1.12, p.x, 1.6 + (i % 2) * 2, p.z, 0.35);
    stone.sphere(C.moss, d * 1.05, p.x, 5.2 - (i % 2), p.z, 0.25);
    // 光る結晶（柱の根元と柱頭）
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      glow.cyl(C.glow, 0, 0.5, 1.1, p.x + Math.sin(a) * (PILLAR_RADIUS + 0.4), 0.55, p.z + Math.cos(a) * (PILLAR_RADIUS + 0.4), 5);
    }
    glow.sphere(C.glow, 0.7, p.x, h + 1.0, p.z);
  }
  // 広場の縁の光る苔（描く設定で減らす）
  const n = Math.max(8, Math.round(C.edgeMoss * Math.min(1.5, Math.max(0.3, quality))));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = ARENA.r - 1.2 - (i % 3) * 0.6;
    glow.sphere(pick([C.moss, C.glow], i), 0.8 + (i % 4) * 0.25, ARENA.x + Math.sin(a) * r, 0.05, ARENA.z + Math.cos(a) * r, 0.25);
  }
  // 床の輪の模様（広場の真ん中の苔の輪と、内側の石の輪）
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    stone.box(C.ring, 1.4, 0.06, 0.35, ARENA.x + Math.sin(a) * 6, 0.03, ARENA.z + Math.cos(a) * 6, a + Math.PI / 2);
    stone.box(C.pillarDark, 1.8, 0.05, 0.4, ARENA.x + Math.sin(a) * 15.5, 0.025, ARENA.z + Math.cos(a) * 15.5, a + Math.PI / 2);
  }
  stone.build("guardianArenaStone").freezeWorldMatrix();
  glow.build("guardianArenaGlow", 0.85).freezeWorldMatrix();
}
