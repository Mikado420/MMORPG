import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { SCARECROW_RADIUS, type CombatTarget, type EnemySnapshot, type HitEvent } from "@mmorpg/shared";
import type { CombatOverlay } from "./combatOverlay";
import { createScarecrowMesh } from "./scarecrowMesh";
import { COMBAT_UI } from "./sceneConfig";
import type { Terrain } from "./terrain/terrain";

interface EnemyEntry {
  snap: EnemySnapshot;
  mesh: Mesh;
  /** 当たって揺れている残り時間（秒） */
  shake: number;
  /** 倒れ具合（0：立っている〜1：倒れている） */
  down: number;
}

/**
 * 敵の表示（server から届いた位置と HP をそのまま見せる）。
 * HP のバーとダメージの数字は CombatOverlay に出す
 */
export class EnemyView {
  private enemies = new Map<string, EnemyEntry>();
  private tmp = new Vector3();

  constructor(
    private scene: Scene,
    private terrain: Terrain,
    private overlay: CombatOverlay,
  ) {}

  /** 向きの補正に使う、攻撃できる敵の一覧（client の予測用） */
  *targets(): Iterable<CombatTarget> {
    for (const { snap } of this.enemies.values()) {
      if (snap.hp > 0) yield { x: snap.x, z: snap.z, radius: radiusOf(snap) };
    }
  }

  /** server から状態が届いたら呼ぶ */
  onState(enemies: readonly EnemySnapshot[], hits: readonly HitEvent[], selfId: string): void {
    const seen = new Set<string>();
    for (const snap of enemies) {
      seen.add(snap.id);
      const e = this.enemies.get(snap.id);
      if (e) e.snap = snap;
      else this.enemies.set(snap.id, { snap, mesh: createScarecrowMesh(this.scene, `enemy-${snap.id}`), shake: 0, down: 0 });
    }
    for (const [id, e] of this.enemies) {
      if (!seen.has(id)) {
        e.mesh.dispose();
        this.enemies.delete(id);
      }
    }
    // 当たった攻撃：ダメージの数字を出し、敵を揺らす
    for (const hit of hits) {
      const e = this.enemies.get(hit.targetId);
      if (!e) continue;
      e.shake = COMBAT_UI.hitShakeSec;
      const ground = this.terrain.standHeight(e.snap.x, e.snap.z);
      this.overlay.addDamage(
        new Vector3(e.snap.x, ground + COMBAT_UI.damageNumberHeight, e.snap.z),
        hit.damage,
        hit.attackerId === selfId,
      );
    }
  }

  /** 毎フレーム呼ぶ（cameraPos から遠い敵の HP のバーは出さない） */
  update(dt: number, cameraPos: Vector3): void {
    for (const e of this.enemies.values()) {
      const { snap, mesh } = e;
      const ground = this.terrain.standHeight(snap.x, snap.z);
      e.shake = Math.max(0, e.shake - dt);
      // HP が 0 の間は後ろへ倒れ、戻ったら起き上がる
      const goal = snap.hp > 0 ? 0 : 1;
      e.down += Math.sign(goal - e.down) * Math.min(Math.abs(goal - e.down), dt * 4);
      const wobble = e.shake > 0 ? Math.sin(e.shake * 60) * 0.12 * (e.shake / COMBAT_UI.hitShakeSec) : 0;
      mesh.position.set(snap.x, ground, snap.z);
      mesh.rotation.set(-COMBAT_UI.downTilt * e.down, snap.facing, wobble);

      this.tmp.set(snap.x, ground + COMBAT_UI.enemyBarHeight, snap.z);
      if (Vector3.Distance(this.tmp, cameraPos) < COMBAT_UI.enemyBarDistance) {
        this.overlay.showBar(snap.id, this.tmp, snap.hp, snap.maxHp);
      }
    }
  }

  /** 全部消す（切断したとき） */
  clear(): void {
    for (const e of this.enemies.values()) e.mesh.dispose();
    this.enemies.clear();
  }
}

/** 敵の種類ごとの体の半径 */
function radiusOf(snap: EnemySnapshot): number {
  switch (snap.kind) {
    case "scarecrow":
      return SCARECROW_RADIUS;
  }
}
