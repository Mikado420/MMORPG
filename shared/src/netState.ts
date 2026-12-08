// 状態のメッセージ（差分）を組み立て直す仕組みと、送る数値の丸め（client・server・テストで使う）

import { NET_ROUND_DIGITS } from "./constants.js";
import type { DropSnapshot, EnemySnapshot, PlayerSnapshot, StateMessage, WorldStateView } from "./net.js";

const ROUND_SCALE = 10 ** NET_ROUND_DIGITS;

/** 送る数値を、小数第 NET_ROUND_DIGITS 位までに丸める（見た目にしか使わない値だけに使う） */
export function roundNet(v: number): number {
  return Math.round(v * ROUND_SCALE) / ROUND_SCALE;
}

/** ほかの人について送られない値の、かわりの値 */
const EMPTY_PLAYER: Omit<PlayerSnapshot, "id"> = {
  x: 0,
  z: 0,
  facing: 0,
  dodgeTimeLeft: 0,
  dodgeCooldownLeft: 0,
  dodgeDirX: 0,
  dodgeDirZ: 1,
  attackCooldownLeft: 0,
  attackCount: 0,
  skillCount: 0,
  lastSkill: 1,
  mp: 0,
  maxMp: 0,
  slashCooldownLeft: 0,
  thrustCooldownLeft: 0,
  speed: 0,
  dashTime: 0,
  slowLeft: 0,
  holdLeft: 0,
  hp: 0,
  maxHp: 0,
  respawnLeft: 0,
  poison: 0,
  march: 0,
  stealth: 0,
  spirit: 0,
  playLeft: 0,
  job: "swordsman",
  level: 1,
  exp: 0,
  lastSeq: 0,
};

/**
 * client 側で、届いた差分を重ねて、近くの人・敵・アイテムの今の状態を持っておく。
 * 変わったものは新しいオブジェクトに置き換える（前の状態と見比べる表示があるため、書き換えない）
 */
export class WorldStateCache {
  readonly players = new Map<string, PlayerSnapshot>();
  readonly enemies = new Map<string, EnemySnapshot>();
  readonly drops = new Map<string, DropSnapshot>();

  /** 届いた状態のメッセージを重ね、部屋全体の状態を返す */
  apply(msg: StateMessage): WorldStateView {
    if (msg.full) this.clear();
    for (const id of msg.gone ?? []) {
      this.players.delete(id);
      this.enemies.delete(id);
      this.drops.delete(id);
    }
    for (const p of msg.players ?? []) {
      this.players.set(p.id, { ...EMPTY_PLAYER, ...this.players.get(p.id), ...p });
    }
    for (const e of msg.enemies ?? []) {
      // はじめて届く敵には、全部の値が入っている
      this.enemies.set(e.id, { ...this.enemies.get(e.id), ...e } as EnemySnapshot);
    }
    for (const d of msg.drops ?? []) this.drops.set(d.id, d);
    return {
      players: new Map(this.players),
      enemies: [...this.enemies.values()],
      drops: [...this.drops.values()],
      hits: msg.hits ?? [],
      pickups: msg.pickups ?? [],
    };
  }

  clear(): void {
    this.players.clear();
    this.enemies.clear();
    this.drops.clear();
  }
}
