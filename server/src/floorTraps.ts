import { PLAYER_RADIUS, roundNet, type WalkableFn } from "@mmorpg/shared";
import type { EnemySim } from "./enemies.js";
import type { AiPlayer } from "./enemyTypes.js";

/** 起動している床の仕掛け1つぶん */
interface Trap {
  x: number;
  z: number;
}

/** 床の仕掛けが使う、部屋の計算の一部 */
export interface FloorTrapHost {
  enemies(): readonly EnemySim[];
  /** 狙える（生きている・部屋にいる）人 */
  targets(): readonly AiPlayer[];
  walkable: WalkableFn;
  rng: () => number;
  /** 作動した仕掛けが、上にいた人に当たった（power は攻撃力の倍率） */
  hit(owner: EnemySim, playerId: string, power: number): void;
  /** 作動した仕掛けが、ポイズンスポアの雲を残す（マッシドキング） */
  spores(x: number, z: number, radius: number, sec: number): void;
  /** 起動した・作動した（部屋の全員に様子を送り直す） */
  changed(): void;
}

/**
 * 床の仕掛け（D2 遺跡の番人の床の仕掛け・D3 マッシドキングの胞子撒き）。敵の決まりの traps で動く。
 * 仕掛けを持つ敵が戦っているあいだ、決まった間隔で、狙える人の足元とまわりに仕掛けを起動する。
 * 少したつと作動して、上にいる人に当たる（起動した仕掛けは、敵が倒れても作動する）。
 * マッシドキングのものは、作動した場所にポイズンスポアの雲が残る
 */
export class FloorTraps {
  /** 起動している仕掛けと、作動するまでの残り時間（秒） */
  private traps: Trap[] = [];
  private left = 0;
  /** 仕掛けを起動した敵（作動したときのダメージに使う） */
  private owner: EnemySim | null = null;
  /** 次に起動するまでの時間（秒）。仕掛けを持つ敵が戦っていなければ null */
  private cooldown: number | null = null;

  constructor(private host: FloorTrapHost) {}

  /** 起動している仕掛けの位置（x, z, x, z, …。様子のメッセージに入れる） */
  positions(): number[] {
    return this.traps.flatMap((s) => [s.x, s.z]);
  }

  /** 時間を進める（dt は秒）：起動しているものは作動させ、仕掛けを持つ敵が戦っていれば、時間が来たら起動する */
  tick(dt: number): void {
    if (this.traps.length > 0) {
      this.left -= dt;
      if (this.left <= 0) this.fire();
      return;
    }
    const owner = this.host.enemies().find((e) => e.def.traps && e.hp > 0);
    const t = owner?.def.traps;
    if (!owner || !t || !owner.targetId) {
      this.cooldown = null;
      return;
    }
    // 戦い始めてから、少し待って最初の仕掛けを起動する
    this.cooldown = (this.cooldown ?? t.everySec / 2) - dt;
    if (this.cooldown <= 0) this.arm(owner);
  }

  /** 敵のまわりで戦っている人の足元と、そのまわりに、仕掛けを起動する */
  private arm(owner: EnemySim): void {
    const t = owner.def.traps!;
    const { rng, walkable } = this.host;
    this.cooldown = t.everySec;
    const spots: Trap[] = [];
    for (const p of this.host.targets()) {
      if (p.hp > 0 && Math.hypot(p.x - owner.x, p.z - owner.z) <= owner.def.leashRange) spots.push({ x: p.x, z: p.z });
    }
    if (spots.length === 0) return;
    for (let i = 0; i < t.count; i++) {
      const base = spots[i % spots.length]!;
      const a = rng() * Math.PI * 2;
      const r = t.radius * 1.6 + rng() * t.radius * 2;
      const x = base.x + Math.sin(a) * r;
      const z = base.z + Math.cos(a) * r;
      if (walkable(x, z)) spots.push({ x, z });
    }
    this.traps = spots.map((s) => ({ x: roundNet(s.x), z: roundNet(s.z) }));
    this.left = t.delaySec;
    this.owner = owner;
    this.host.changed();
  }

  /** 起動している仕掛けを作動させ、上にいる人に当てる（1人に1回だけ）。胞子の雲を残すものは残す */
  private fire(): void {
    const owner = this.owner;
    const t = owner?.def.traps;
    if (owner && t) {
      if (t.power > 0) {
        for (const p of this.host.targets()) {
          if (p.hp <= 0) continue;
          if (this.traps.some((s) => Math.hypot(p.x - s.x, p.z - s.z) <= t.radius + PLAYER_RADIUS)) this.host.hit(owner, p.id, t.power);
        }
      }
      if (t.spores) for (const s of this.traps) this.host.spores(s.x, s.z, t.radius, t.spores);
    }
    this.traps = [];
    this.owner = null;
    this.host.changed();
  }
}
