import {
  SCARECROW_RADIUS,
  SCARECROW_RESET_SEC,
  SCARECROW_STATS,
  SCARECROW_X,
  SCARECROW_Z,
  type CombatStats,
  type CombatTarget,
  type EnemyKind,
  type EnemySnapshot,
} from "@mmorpg/shared";

/** server だけが持つ敵1体ぶんの情報 */
export interface EnemySim extends CombatTarget {
  id: string;
  kind: EnemyKind;
  facing: number;
  stats: CombatStats;
  hp: number;
  /** HP が 0 になってから元に戻るまでの残り時間（秒）。生きている間は 0 */
  resetLeft: number;
}

/**
 * 部屋の中の敵（今は動かない訓練用のかかしだけ）。
 * HP の増減は server だけで行い、全員に同じ値を配る
 */
export class Enemies {
  private list: EnemySim[] = [];

  constructor() {
    this.list.push({
      id: "scarecrow-1",
      kind: "scarecrow",
      x: SCARECROW_X,
      z: SCARECROW_Z,
      radius: SCARECROW_RADIUS,
      // 王都（南）のほうを向かせる
      facing: Math.PI,
      stats: SCARECROW_STATS,
      hp: SCARECROW_STATS.maxHp,
      resetLeft: 0,
    });
  }

  /** 攻撃を受けられる（生きている）敵 */
  *alive(): Iterable<EnemySim> {
    for (const e of this.list) if (e.hp > 0) yield e;
  }

  /** ダメージを与える。HP が 0 になったら、しばらくして元に戻す */
  damage(enemy: EnemySim, amount: number): void {
    enemy.hp = Math.max(0, enemy.hp - amount);
    if (enemy.hp === 0) enemy.resetLeft = SCARECROW_RESET_SEC;
  }

  /** 決まった間隔で呼ぶ（dt は秒） */
  tick(dt: number): void {
    for (const e of this.list) {
      if (e.resetLeft <= 0) continue;
      e.resetLeft -= dt;
      if (e.resetLeft <= 0) {
        e.resetLeft = 0;
        e.hp = e.stats.maxHp;
      }
    }
  }

  snapshot(): EnemySnapshot[] {
    return this.list.map((e) => ({
      id: e.id,
      kind: e.kind,
      x: e.x,
      z: e.z,
      facing: e.facing,
      hp: e.hp,
      maxHp: e.stats.maxHp,
    }));
  }
}
