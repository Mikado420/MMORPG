import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, ROOT_MAP, distToSegment, type CaveHall } from "@mmorpg/shared";
import { SporeCloudFx, fxMaterial } from "../forest/sporeCloudFx";
import { Parts, pick } from "../town/parts";
import { ROOT_PROPS as C } from "./rootConfig";

/** 根の迷宮だけの小物を、届いた様子に合わせて動かす */
export interface RootProps {
  /** マッシドキングの胞子撒きの印（x, z, x, z, …）。消えたものは作動して、その場所に胞子の雲が残る */
  setTraps(traps: readonly number[]): void;
  update(dt: number): void;
}

/** いつも同じ並びになる乱数 */
function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 広間の壁ぎわ（a の向き）が、通路の口やほかの広間に面していないか */
function isWall(h: CaveHall, a: number): boolean {
  const x = h.x + Math.sin(a) * (h.r + 1);
  const z = h.z + Math.cos(a) * (h.r + 1);
  return (
    !ROOT_MAP.corridors.some((c) => distToSegment(x, z, c.ax, c.az, c.bx, c.bz) < c.halfWidth + 1.6) &&
    !ROOT_MAP.halls.some((o) => o !== h && Math.hypot(x - o.x, z - o.z) < o.r + 1)
  );
}

/** 横たわる根（a から b へ。太さ d、床からの高さ y） */
function lyingRoot(p: Parts, color: string, ax: number, az: number, bx: number, bz: number, d: number, y: number): void {
  const len = Math.hypot(bx - ax, bz - az);
  const m = p.cyl(color, d * 0.75, d, len, (ax + bx) / 2, y, (az + bz) / 2, 7);
  m.rotation.set(Math.PI / 2, Math.atan2(bx - ax, bz - az), 0);
}

/**
 * 根の景色：通路の両わきを這う太い根、広間の壁から床へ突き出す根、光る茸の群れ。
 * quality（?deco=）で根と茸を減らせる
 */
function createRoots(scene: Scene, quality: number): void {
  const rand = mulberry(11);
  const roots = new Parts(scene);
  const shrooms = new Parts(scene);
  const caps = new Parts(scene);
  const step = C.archStep / Math.max(0.5, Math.min(1, quality));
  // 通路の両わきの根（少しうねらせて、いくつかに分ける）
  for (const c of ROOT_MAP.corridors) {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    const [dx, dz] = [(c.bx - c.ax) / len, (c.bz - c.az) / len];
    for (const s of [-1, 1]) {
      for (let t = 0; t < len; t += step) {
        const t2 = Math.min(len, t + step * 0.9);
        const off = c.halfWidth + 0.35 + rand() * 0.3;
        const off2 = c.halfWidth + 0.35 + rand() * 0.3;
        lyingRoot(roots, pick(C.root, Math.floor(rand() * 9)), c.ax + dx * t - dz * s * off, c.az + dz * t + dx * s * off,
          c.ax + dx * t2 - dz * s * off2, c.az + dz * t2 + dx * s * off2, 0.7 + rand() * 0.5, 0.3);
      }
    }
  }
  ROOT_MAP.halls.forEach((h, i) => {
    // 壁から床へ突き出す、斜めの太い根
    const n = Math.round((h.r > 10 ? 7 : 4) * Math.min(1, quality));
    for (let k = 0; k < n; k++) {
      const a = i * 1.3 + (k / n) * Math.PI * 2 + rand() * 0.3;
      if (!isWall(h, a)) continue;
      const x = h.x + Math.sin(a) * (h.r + 0.3);
      const z = h.z + Math.cos(a) * (h.r + 0.3);
      const m = roots.cyl(pick(C.root, k + i), 0.35, 1.3 + rand() * 0.5, 4.5, x, 1.2, z, 7);
      // 根元は壁の中、先は床へ（広間の中心のほうへ傾ける）
      m.rotation.set(-1.05, a, 0);
      roots.sphere(C.moss, 1.3, x, 1.9, z, 0.5);
    }
    // 光る茸の群れ（壁ぎわ）
    const m = Math.round(C.shroomsPerHall * Math.min(1, quality));
    for (let k = 0; k < m; k++) {
      const a = i * 2.1 + (k / Math.max(1, m)) * Math.PI * 2 + 0.5;
      if (!isWall(h, a)) continue;
      const x = h.x + Math.sin(a) * (h.r - 0.5);
      const z = h.z + Math.cos(a) * (h.r - 0.5);
      for (let j = 0; j < 3; j++) {
        const sx = x + (j - 1) * 0.35;
        const tall = 0.25 + j * 0.15;
        shrooms.cyl(C.shroomStem, 0.07, 0.1, tall, sx, tall / 2, z, 5);
        caps.sphere(pick(C.shroomCap, i + k), 0.32 + j * 0.08, sx, tall, z, 0.5);
      }
    }
  });
  for (const mesh of [roots.build("rootRoots"), shrooms.build("rootShroomStems", 0.3)]) mesh.freezeWorldMatrix();
  caps.build("rootShroomCaps", 0.9).freezeWorldMatrix();
}

/** D3 古樹の根の迷宮の小物：根・光る茸と、マッシドキングの胞子撒きの印と雲 */
export function createRootProps(scene: Scene, quality: number): RootProps {
  createRoots(scene, quality);
  const traps = ENEMY_DEFS.mushroom_king.traps!;
  const warnMat = fxMaterial(scene, "rootSporeWarn", C.sporeWarn, true, 0.5);
  const clouds = new SporeCloudFx(scene);
  const warns: Mesh[] = [];
  let armed: number[] = [];
  const warnAt = (i: number): Mesh => {
    while (warns.length <= i) {
      const m = CreateDisc(`rootSporeWarn${warns.length}`, { radius: traps.radius, tessellation: 28 }, scene);
      m.material = warnMat;
      m.rotation.x = Math.PI / 2;
      m.isPickable = false;
      warns.push(m);
    }
    return warns[i]!;
  };

  let t = 0;
  return {
    setTraps(list) {
      // 消えた印は作動した：その場所に胞子の雲が残る（server と同じ半径・時間）
      for (let i = 0; i < armed.length; i += 2) {
        const still = list.some((_, j) => j % 2 === 0 && list[j] === armed[i] && list[j + 1] === armed[i + 1]);
        if (!still) clouds.add(armed[i]!, 0, armed[i + 1]!, traps.radius, traps.spores ?? 0);
      }
      armed = [...list];
      const n = list.length / 2;
      for (let i = 0; i < Math.max(n, warns.length); i++) {
        if (i >= n) {
          warns[i]!.setEnabled(false);
          continue;
        }
        const m = warnAt(i);
        m.position.set(list[i * 2]!, 0.06, list[i * 2 + 1]!);
        m.setEnabled(true);
      }
    },
    update(dt) {
      t += dt;
      warnMat.alpha = 0.2 + Math.abs(Math.sin(t * 7)) * 0.4;
      clouds.tick(dt);
    },
  };
}
