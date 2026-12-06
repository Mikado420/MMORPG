import {
  DROP_LIFETIME_SEC,
  DROP_PICKUP_DELAY_SEC,
  DROP_SCATTER_M,
  MAX_DROPS,
  PICKUP_RADIUS,
  type DropRule,
  type DropSnapshot,
  type ItemId,
  type WalkableFn,
} from "@mmorpg/shared";

/** server だけが持つ、落ちているアイテム1つぶんの情報 */
interface DropSim {
  id: string;
  item: ItemId;
  count: number;
  x: number;
  z: number;
  /** 落ちてからの時間（秒） */
  age: number;
}

/** 拾えるプレイヤー */
export interface Picker {
  id: string;
  x: number;
  z: number;
}

/** 拾われたアイテム */
export interface Picked {
  playerId: string;
  item: ItemId;
  count: number;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * 地面に落ちているアイテム。落とす・拾う・消えるのは server だけで決める。
 * 近づいたプレイヤーが拾う（早い者勝ち）
 */
export class Drops {
  private list: DropSim[] = [];
  private nextId = 1;

  constructor(
    private walkable: WalkableFn,
    private rng: () => number = Math.random,
  ) {}

  /** 倒した敵の場所 (x, z) に、決まりに従って抽選して落とす */
  spawn(x: number, z: number, rules: readonly DropRule[]): void {
    for (const rule of rules) {
      if (this.rng() >= rule.chance) continue;
      const count = rule.min + Math.floor(this.rng() * (rule.max - rule.min + 1));
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * DROP_SCATTER_M;
      let dx = x + Math.sin(a) * r;
      let dz = z + Math.cos(a) * r;
      if (!this.walkable(dx, dz)) {
        dx = x;
        dz = z;
      }
      this.list.push({ id: `d${this.nextId++}`, item: rule.item, count, x: dx, z: dz, age: 0 });
    }
    if (this.list.length > MAX_DROPS) this.list.splice(0, this.list.length - MAX_DROPS);
  }

  /** 決まった間隔で呼ぶ（dt は秒）。古いものを消し、近くのプレイヤーに拾わせる */
  tick(dt: number, pickers: readonly Picker[]): Picked[] {
    const picked: Picked[] = [];
    this.list = this.list.filter((d) => {
      d.age += dt;
      if (d.age >= DROP_LIFETIME_SEC) return false;
      if (d.age < DROP_PICKUP_DELAY_SEC) return true;
      let best: Picker | null = null;
      let bestDist = PICKUP_RADIUS;
      for (const p of pickers) {
        const dist = Math.hypot(p.x - d.x, p.z - d.z);
        if (dist <= bestDist) {
          best = p;
          bestDist = dist;
        }
      }
      if (!best) return true;
      picked.push({ playerId: best.id, item: d.item, count: d.count });
      return false;
    });
    return picked;
  }

  snapshot(): DropSnapshot[] {
    return this.list.map((d) => ({ id: d.id, item: d.item, count: d.count, x: round2(d.x), z: round2(d.z) }));
  }
}
