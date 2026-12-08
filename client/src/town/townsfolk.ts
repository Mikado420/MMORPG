import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
import type { Scene } from "@babylonjs/core/scene";
import { CAPITAL_X, CAPITAL_Z, TOWNSFOLK, TOWNSFOLK_HOMES, inCapitalObstacle } from "@mmorpg/shared";
import type { GraphicsLevel } from "../graphics";
import type { Terrain } from "../terrain/terrain";
import { FOLK_LOOK as L } from "./decorLook";
import { Parts } from "./parts";

/** 町の人の動きは、これより遠いと止めて隠す（m） */
const ACTIVE_RANGE = 160;

interface Folk {
  mesh: InstancedMesh;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  goalX: number;
  goalZ: number;
  pause: number;
  phase: number;
  yaw: number;
}

/** 見た目だけの町の人の元の形（服の色と髪の色ごと）。足元が原点 */
function folkTemplate(scene: Scene, clothes: string, hair: string, name: string) {
  const p = new Parts(scene);
  p.box(L.trousers, 0.5, 0.8, 0.3, 0, 0.4, 0);
  p.box(clothes, 0.62, 0.7, 0.34, 0, 1.15, 0);
  p.sphere(L.skin, 0.4, 0, 1.7, 0, 1);
  p.sphere(hair, 0.44, 0, 1.78, -0.03, 0.8);
  p.box(clothes, 0.14, 0.6, 0.16, -0.4, 1.15, 0);
  p.box(clothes, 0.14, 0.6, 0.16, 0.4, 1.15, 0);
  const mesh = p.build(name);
  mesh.isVisible = false;
  return mesh;
}

/**
 * 王都を歩きまわる、見た目だけの町の人（話しかけられない）。client だけで動き、建物・露店・噴水・城壁には入らない
 * （当たりは shared の inCapitalObstacle。キャラと同じもの）。画質が低いほど人数が減る
 */
export class Townsfolk {
  private folks: Folk[] = [];
  private t = 0;

  constructor(scene: Scene, private terrain: Terrain, level: GraphicsLevel) {
    const templates = L.clothes.map((c, i) => folkTemplate(scene, c, L.hair[i % L.hair.length]!, `folk${i}`));
    const root = new TransformNode("townsfolk", scene);
    const n = Math.min(TOWNSFOLK.count[level], TOWNSFOLK_HOMES.length);
    for (let i = 0; i < n; i++) {
      const [hx, hz] = TOWNSFOLK_HOMES[i]!;
      const x = CAPITAL_X + hx;
      const z = CAPITAL_Z + hz;
      const mesh = templates[i % templates.length]!.createInstance(`folk-i${i}`);
      mesh.parent = root;
      mesh.isPickable = false;
      const f: Folk = { mesh, homeX: x, homeZ: z, x, z, goalX: x, goalZ: z, pause: Math.random() * TOWNSFOLK.pauseMax, phase: Math.random() * 6, yaw: Math.random() * 6.28 };
      this.folks.push(f);
      this.place(f);
    }
  }

  private canStand(x: number, z: number): boolean {
    return !inCapitalObstacle(x, z) && this.terrain.walkable(x, z);
  }

  private pickGoal(f: Folk): void {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * TOWNSFOLK.roam;
      const x = f.homeX + Math.cos(a) * r;
      const z = f.homeZ + Math.sin(a) * r;
      if (this.canStand(x, z)) {
        f.goalX = x;
        f.goalZ = z;
        return;
      }
    }
    f.goalX = f.homeX;
    f.goalZ = f.homeZ;
  }

  private place(f: Folk): void {
    const swing = f.pause > 0 ? 0 : Math.sin(f.phase);
    f.mesh.position.set(f.x, this.terrain.standHeight(f.x, f.z) + Math.abs(swing) * L.bob, f.z);
    f.mesh.rotation.y = f.yaw;
    f.mesh.rotation.z = swing * L.swing * 0.1;
  }

  /** 毎フレーム呼ぶ。px, pz はキャラの位置（遠い人は動かさない） */
  update(dt: number, px: number, pz: number): void {
    this.t += dt;
    for (const f of this.folks) {
      const near = Math.abs(f.x - px) < ACTIVE_RANGE && Math.abs(f.z - pz) < ACTIVE_RANGE;
      if (f.mesh.isEnabled() !== near) f.mesh.setEnabled(near);
      if (!near) continue;
      if (f.pause > 0) {
        f.pause -= dt;
        if (f.pause <= 0) this.pickGoal(f);
      } else {
        const dx = f.goalX - f.x;
        const dz = f.goalZ - f.z;
        const d = Math.hypot(dx, dz);
        if (d < TOWNSFOLK.arrive) {
          f.pause = TOWNSFOLK.pauseMin + Math.random() * (TOWNSFOLK.pauseMax - TOWNSFOLK.pauseMin);
        } else {
          const step = Math.min(d, TOWNSFOLK.speed * dt);
          const nx = f.x + (dx / d) * step;
          const nz = f.z + (dz / d) * step;
          if (this.canStand(nx, nz)) {
            f.x = nx;
            f.z = nz;
            f.yaw = Math.atan2(dx, dz);
            f.phase += dt * L.stepRate;
          } else {
            // 行き止まり：立ち止まって、別の行き先を選ぶ
            f.pause = TOWNSFOLK.pauseMin;
          }
        }
      }
      this.place(f);
    }
  }
}
