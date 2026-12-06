import { ENEMY_DEFS, enemyStats, expandCamps, type EnemySnapshot, type EnemySpawn, type WalkableFn } from "@mmorpg/shared";
import { actOf, engage, startIdle, stepEnemy, type AiPlayer, type EnemySim } from "./enemyAi.js";

export type { EnemySim } from "./enemyAi.js";

/** 小数を2けたに丸める（送る量を減らすため。見た目にしか使わない値だけに使う） */
const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * 部屋の中の敵（かかし・草原スライム・角兎）。
 * 出現・動き・攻撃・HP の増減は server だけで行い、全員に同じ値を配る。
 * 倒されると、しばらくして同じ場所に戻ってくる
 */
export class Enemies {
  private list: EnemySim[];

  /**
   * @param spawns 出現位置の一覧（テストで変えたいときだけ渡す）
   * @param rng 乱数（テストで結果を決めたいときだけ渡す）
   */
  constructor(
    spawns: readonly EnemySpawn[] = expandCamps(),
    private rng: () => number = Math.random,
  ) {
    this.list = spawns.map((s) => {
      const stats = enemyStats(s.kind, s.level);
      const e: EnemySim = {
        id: s.id,
        kind: s.kind,
        def: ENEMY_DEFS[s.kind],
        level: s.level,
        camp: s.camp,
        homeX: s.x,
        homeZ: s.z,
        homeFacing: s.facing,
        x: s.x,
        z: s.z,
        radius: ENEMY_DEFS[s.kind].radius,
        facing: s.facing,
        stats,
        hp: stats.maxHp,
        state: "idle",
        timer: 0,
        targetId: null,
        goalX: s.x,
        goalZ: s.z,
        dashDirX: 0,
        dashDirZ: 1,
        dashLeft: 0,
        respawnLeft: 0,
        attackers: new Set(),
      };
      // 最初は少しずつずらして動き出す
      startIdle(e, rng);
      e.timer *= rng();
      return e;
    });
  }

  /** 攻撃を受けられる（生きている）敵 */
  *alive(): Iterable<EnemySim> {
    for (const e of this.list) if (e.hp > 0) yield e;
  }

  get(id: string): EnemySim | undefined {
    return this.list.find((e) => e.id === id);
  }

  /**
   * プレイヤーの攻撃でダメージを与える。倒したら true（e.attackers に経験値を配る相手が残っている）。
   * 倒れなければ、攻撃した相手を狙う（群れなら仲間も）
   */
  damage(enemy: EnemySim, amount: number, attackerId: string): boolean {
    if (enemy.hp <= 0) return false;
    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.attackers.add(attackerId);
    if (enemy.hp === 0) {
      enemy.respawnLeft = enemy.def.respawnSec;
      enemy.state = "idle";
      enemy.targetId = null;
      return true;
    }
    if (engage(enemy, attackerId)) this.alertPack(enemy, attackerId);
    return false;
  }

  /**
   * 決まった間隔で呼ぶ（dt は秒）。敵を動かし、攻撃が当たったら hitPlayer を呼ぶ
   */
  tick(dt: number, players: readonly AiPlayer[], walkable: WalkableFn, hitPlayer: (e: EnemySim, p: AiPlayer) => void): void {
    const ctx = { players, walkable, rng: this.rng, hitPlayer, alertPack: (e: EnemySim, id: string) => this.alertPack(e, id) };
    for (const e of this.list) {
      if (e.hp > 0) {
        stepEnemy(e, dt, ctx);
        continue;
      }
      e.respawnLeft -= dt;
      if (e.respawnLeft <= 0) this.respawn(e);
    }
    this.separate(walkable);
  }

  /** 同じ場所に、HP を満たして戻す */
  private respawn(e: EnemySim): void {
    e.respawnLeft = 0;
    e.x = e.homeX;
    e.z = e.homeZ;
    e.facing = e.homeFacing;
    e.hp = e.stats.maxHp;
    e.attackers.clear();
    startIdle(e, this.rng);
  }

  /** 群れの仲間に、同じ相手を狙わせる */
  private alertPack(from: EnemySim, playerId: string): void {
    if (!from.def.pack) return;
    for (const e of this.list) {
      if (e !== from && e.camp === from.camp) engage(e, playerId);
    }
  }

  /** 重なった敵どうしを押し離す（群れが1か所に固まらないように） */
  private separate(walkable: WalkableFn): void {
    for (let i = 0; i < this.list.length; i++) {
      const a = this.list[i]!;
      if (a.hp <= 0) continue;
      for (let j = i + 1; j < this.list.length; j++) {
        const b = this.list[j]!;
        if (b.hp <= 0) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const overlap = a.radius + b.radius - dist;
        if (overlap <= 0 || dist < 1e-6) continue;
        // 動かない敵（かかし）は押されない
        const aFixed = a.def.walkSpeed <= 0;
        const bFixed = b.def.walkSpeed <= 0;
        if (aFixed && bFixed) continue;
        const ka = aFixed ? 0 : bFixed ? 1 : 0.5;
        const kb = 1 - ka;
        nudge(a, (-dx / dist) * overlap * ka, (-dz / dist) * overlap * ka, walkable);
        nudge(b, (dx / dist) * overlap * kb, (dz / dist) * overlap * kb, walkable);
      }
    }
  }

  snapshot(): EnemySnapshot[] {
    return this.list.map((e) => ({
      id: e.id,
      kind: e.kind,
      level: e.level,
      x: round2(e.x),
      z: round2(e.z),
      facing: round2(e.facing),
      act: actOf(e),
      hp: e.hp,
      maxHp: e.stats.maxHp,
    }));
  }
}

function nudge(e: EnemySim, dx: number, dz: number, walkable: WalkableFn): void {
  if (dx === 0 && dz === 0) return;
  if (walkable(e.x + dx, e.z + dz)) {
    e.x += dx;
    e.z += dz;
  }
}
