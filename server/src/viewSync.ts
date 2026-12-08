import {
  VIEW_HYSTERESIS_M,
  VIEW_RADIUS_M,
  roundNet,
  type DropSnapshot,
  type EnemyPatch,
  type EnemySnapshot,
  type HitEvent,
  type PickupEvent,
  type PlayerPatch,
  type PlayerSnapshot,
  type StateMessage,
} from "@mmorpg/shared";

/** 1回の配信で全員に共通する材料（1回だけ作り、接続ごとの ClientView で使い回す。あとから書き換えない） */
export interface WorldFrame {
  tick: number;
  /** 本人に送る、丸めていない状態（自分の予測のやり直しに使うため、丸めない） */
  players: ReadonlyMap<string, PlayerSnapshot>;
  /** ほかの人に送る、見た目に使うものだけを丸めた状態 */
  publicPlayers: ReadonlyMap<string, PlayerPatch>;
  enemies: readonly EnemySnapshot[];
  drops: readonly DropSnapshot[];
  hits: readonly HitEvent[];
  pickups: readonly PickupEvent[];
}

/** ほかの人に見せる値だけを取り出し、位置と向きを丸める */
export function publicView(p: PlayerSnapshot): PlayerPatch {
  return {
    id: p.id,
    x: roundNet(p.x),
    z: roundNet(p.z),
    facing: roundNet(p.facing),
    hp: p.hp,
    maxHp: p.maxHp,
    job: p.job,
    weaponTier: p.weaponTier ?? 0,
    level: p.level,
    attackCount: p.attackCount,
    skillCount: p.skillCount,
    lastSkill: p.lastSkill,
    poison: p.poison ?? 0,
    march: p.march ?? 0,
    stealth: p.stealth ?? 0,
    spirit: p.spirit ?? 0,
  };
}

export function makeFrame(
  tick: number,
  players: readonly PlayerSnapshot[],
  enemies: readonly EnemySnapshot[],
  drops: readonly DropSnapshot[],
  hits: readonly HitEvent[],
  pickups: readonly PickupEvent[],
): WorldFrame {
  return {
    tick,
    players: new Map(players.map((p) => [p.id, p])),
    publicPlayers: new Map(players.map((p) => [p.id, publicView(p)])),
    enemies,
    drops,
    hits,
    pickups,
  };
}

/** 送るもの1つぶん（id と、いくつかの値） */
interface Item {
  readonly id: string;
  readonly [key: string]: unknown;
}

const asItem = (v: object): Item => v as Item;

/** 前に送ったものと見比べ、変わった値だけを入れて返す（はじめてなら全部。変わっていなければ null） */
function diff(prev: Item | undefined, next: Item): Item | null {
  if (!prev) return next;
  let patch: Record<string, unknown> | null = null;
  for (const key in next) {
    if (key !== "id" && next[key] !== prev[key]) (patch ??= { id: next.id })[key] = next[key];
  }
  return patch as Item | null;
}

/**
 * 1つの接続に何を送ったかを覚えておき、その人の近くのもの（VIEW_RADIUS_M 以内）の、
 * 変わったところだけを送る。遠くへ行ったもの・いなくなったものは gone で知らせる
 */
export class ClientView {
  /** 最後に送った値（id → 値） */
  private players = new Map<string, Item>();
  private enemies = new Map<string, Item>();
  private drops = new Set<string>();
  private started = false;

  /** selfId の人に送るメッセージを作る（送るものがなければ null） */
  build(selfId: string, frame: WorldFrame): StateMessage | null {
    const self = frame.players.get(selfId);
    if (!self) return null;
    // 一度送り始めたものは、少し遠くまで送り続ける
    const near = (x: number, z: number, known: boolean): boolean => {
      const r = VIEW_RADIUS_M + (known ? VIEW_HYSTERESIS_M : 0);
      const dx = x - self.x;
      const dz = z - self.z;
      return dx * dx + dz * dz <= r * r;
    };
    const gone: string[] = [];

    const players = syncItems(this.players, gone, function* () {
      for (const [id, p] of frame.players) {
        if (id === selfId) yield { item: asItem(p), keep: () => true };
        else yield { item: asItem(frame.publicPlayers.get(id)!), keep: (known: boolean) => near(p.x, p.z, known) };
      }
    });
    const enemies = syncItems(this.enemies, gone, function* () {
      for (const e of frame.enemies) yield { item: asItem(e), keep: (known: boolean) => near(e.x, e.z, known) };
    });

    const drops: DropSnapshot[] = [];
    const seenDrops = new Set<string>();
    for (const d of frame.drops) {
      const known = this.drops.has(d.id);
      if (!near(d.x, d.z, known)) continue;
      seenDrops.add(d.id);
      if (!known) drops.push(d);
    }
    for (const id of this.drops) if (!seenDrops.has(id)) gone.push(id);
    this.drops = seenDrops;

    // 当たった攻撃は、当たった相手が見えているもの（と自分の攻撃）だけ。拾ったのは、拾った人が見えているものだけ
    const visible = (id: string): boolean => this.players.has(id) || this.enemies.has(id);
    const hits = frame.hits.filter((h) => visible(h.targetId) || h.attackerId === selfId);
    const pickups = frame.pickups.filter((p) => this.players.has(p.playerId));

    const msg: StateMessage = { type: "state", tick: frame.tick };
    if (!this.started) {
      msg.full = true;
      this.started = true;
    }
    if (players.length > 0) msg.players = players as unknown as PlayerPatch[];
    if (enemies.length > 0) msg.enemies = enemies as unknown as EnemyPatch[];
    if (drops.length > 0) msg.drops = drops;
    if (gone.length > 0) msg.gone = gone;
    if (hits.length > 0) msg.hits = hits;
    if (pickups.length > 0) msg.pickups = pickups;
    return Object.keys(msg).length > 2 ? msg : null;
  }
}

/**
 * 送るものの一覧を、前に送った値（sent）と見比べて差分を作り、sent を新しい値に置き換える。
 * keep(前に送っていたか) が false のもの、一覧から消えたものは gone に入れる
 */
function syncItems(
  sent: Map<string, Item>,
  gone: string[],
  list: () => Iterable<{ item: Item; keep: (known: boolean) => boolean }>,
): Item[] {
  const patches: Item[] = [];
  const seen = new Set<string>();
  for (const { item, keep } of list()) {
    const prev = sent.get(item.id);
    if (!keep(prev !== undefined)) continue;
    seen.add(item.id);
    const patch = diff(prev, item);
    if (patch) patches.push(patch);
    sent.set(item.id, item);
  }
  for (const id of sent.keys()) {
    if (seen.has(id)) continue;
    sent.delete(id);
    gone.push(id);
  }
  return patches;
}
