import {
  ENEMY_DEFS,
  enemyStats,
  expandCamps,
  isSubmerged,
  roundNet,
  isLightAttack,
  type Element,
  type EnemySnapshot,
  type EnemySpawn,
  type WalkableFn,
} from "@mmorpg/shared";
import { actOf, engage, startIdle, stepEnemy, type AiContext, type AiPlayer, type EnemySim } from "./enemyAi.js";
import { enrage, summonSpots } from "./enemyCaveAi.js";
import { disguise } from "./enemyGorgeAi.js";
import { swimWalkable } from "./enemyLakeAi.js";
import { isPeaceful } from "./enemyNightAi.js";
import { SporeClouds } from "./sporeClouds.js";

export type { EnemySim } from "./enemyAi.js";

/** 呼ばれた手下が倒れてから、一覧から消すまでの時間（秒。倒れる見た目のぶん） */
const SUMMON_REMOVE_SEC = 3;

/** 出現位置から、敵1体ぶんの情報を作る */
function createEnemy(s: EnemySpawn, rng: () => number, summoned = false): EnemySim {
  const def = ENEMY_DEFS[s.kind];
  const stats = enemyStats(s.kind, s.level);
  // 夜の敵は、夜になるまでいない
  const gone = !!def.nightOnly;
  const e: EnemySim = {
    id: s.id,
    kind: s.kind,
    def,
    baseDef: def,
    level: s.level,
    camp: s.camp,
    slot: s.slot,
    homeX: s.x,
    homeZ: s.z,
    homeFacing: s.facing,
    x: s.x,
    z: s.z,
    radius: def.radius,
    facing: s.facing,
    stats,
    hp: gone ? 0 : stats.maxHp,
    state: "idle",
    timer: 0,
    targetId: null,
    goalX: s.x,
    goalZ: s.z,
    dashDirX: 0,
    dashDirZ: 1,
    dashLeft: 0,
    dashHit: new Set(),
    shotX: 0,
    shotZ: 0,
    pullId: null,
    healTargetId: null,
    skillTimer: def.summon ? def.summon.everySec / 2 : 0,
    regenAcc: 0,
    tailing: false,
    hidden: !!def.ambush,
    enraged: false,
    summoned,
    respawnLeft: 0,
    gone,
    risen: false,
    riseLeft: 0,
    carry: null,
    revealLeft: 0,
    rootLeft: 0,
    slowLeft: 0,
    slowMult: 1,
    discordLeft: 0,
    discordDown: 0,
    poisonLeft: 0,
    poisonTimer: 0,
    poisonScale: 1,
    poisonOwner: null,
    cloaked: false,
    attackers: new Set(),
  };
  startIdle(e, rng);
  return e;
}

/**
 * 部屋の中の敵（かかし・草原の敵・風車の丘の敵とキングボア・洞窟の敵）。
 * 出現・動き・攻撃・HP の増減は server だけで行い、全員に同じ値を配る。
 * 外の大陸では、倒されるとしばらくして同じ場所に戻ってくる。洞窟では戻ってこない
 */
export class Enemies {
  private list: EnemySim[];
  /** 人数に合わせた強さの倍率（洞窟で使う。1 なら元のまま） */
  private scale = { hp: 1, attack: 1 };
  private summonCount = 0;
  /** 入れない場所の判定（tick で受け取ったもの。手下を呼ぶ場所に使う） */
  private walkable: WalkableFn = () => true;
  /** 倒れたマッシドが残したポイズンスポアの雲（部屋の計算で、中にいる人を毒にする） */
  readonly spores = new SporeClouds();

  /**
   * @param spawns 出現位置の一覧（テストで変えたいときだけ渡す）
   * @param rng 乱数（テストで結果を決めたいときだけ渡す）
   * @param respawn 倒された敵が戻ってくるか
   */
  constructor(
    spawns: readonly EnemySpawn[] = expandCamps(),
    private rng: () => number = Math.random,
    private respawn = true,
  ) {
    this.list = spawns.map((s) => {
      const e = createEnemy(s, rng);
      // 最初は少しずつずらして動き出す
      e.timer *= rng();
      return e;
    });
  }

  /** 夜か（夜の敵が出る時間。RoomSim が決まった間隔で知らせる） */
  private night = false;

  setNight(night: boolean): void {
    this.night = night;
  }

  /**
   * 攻撃を受けられる（いて、生きていて、水の中に潜っていない）敵。姿を消している敵（インプ）は、
   * 範囲攻撃（area）のときだけ含める
   */
  *alive(area = false): Iterable<EnemySim> {
    for (const e of this.list) {
      if (e.gone || e.hp <= 0 || (e.cloaked && !area) || isSubmerged(e.def, actOf(e), e.x, e.z)) continue;
      yield e;
    }
  }

  /** すべての敵（倒れているものも） */
  all(): readonly EnemySim[] {
    return this.list;
  }

  get(id: string): EnemySim | undefined {
    return this.list.find((e) => e.id === id);
  }

  /**
   * 人数に合わせた強さの倍率を変える。HP は今の割合を保ったまま、最大 HP に合わせる
   */
  setScale(scale: { hp: number; attack: number }): void {
    this.scale = { ...scale };
    for (const e of this.list) this.applyScale(e);
  }

  private applyScale(e: EnemySim): void {
    const base = enemyStats(e.kind, e.level);
    const ratio = e.stats.maxHp > 0 ? e.hp / e.stats.maxHp : 1;
    e.stats = { ...base, maxHp: Math.round(base.maxHp * this.scale.hp), attack: Math.round(base.attack * this.scale.attack) };
    e.hp = e.hp <= 0 ? 0 : Math.max(1, Math.round(e.stats.maxHp * ratio));
  }

  /**
   * プレイヤーの攻撃でダメージを与える。倒したら true（e.attackers に経験値を配る相手が残っている）。
   * 倒れなければ、攻撃した相手を狙う（群れなら仲間も）。激昂する敵は、HP が減ると激昂して手下を呼ぶ
   */
  damage(enemy: EnemySim, amount: number, attackerId: string, element: Element = "none"): boolean {
    if (enemy.hp <= 0) return false;
    enemy.hp = Math.max(0, enemy.hp - amount);
    enemy.attackers.add(attackerId);
    if (enemy.hp === 0) {
      // 骸骨兵：光属性以外でとどめを刺されると、あとで一度だけ起き上がる（倒した扱いにはしない）
      const rise = enemy.def.rise;
      if (rise && !enemy.risen && !isLightAttack(element)) {
        enemy.riseLeft = rise.sec;
        enemy.state = "idle";
        enemy.targetId = null;
        return false;
      }
      this.spores.add(enemy.def, enemy.x, enemy.z);
      enemy.respawnLeft = this.respawn ? enemy.def.respawnSec : SUMMON_REMOVE_SEC;
      enemy.state = "idle";
      enemy.targetId = null;
      return true;
    }
    if (engage(enemy, attackerId)) this.alertPack(enemy, attackerId);
    if (enrage(enemy)) this.summon(enemy);
    return false;
  }

  /** 攻撃を受けたわけではないが、相手に気づく（魔法を跳ね返したとき。群れなら仲間も） */
  provoke(enemy: EnemySim, playerId: string): void {
    if (engage(enemy, playerId)) this.alertPack(enemy, playerId);
  }

  /**
   * 決まった間隔で呼ぶ（dt は秒）。敵を動かし、攻撃が当たったら hitPlayer を、仲間を回復したら healed を、
   * 舌でプレイヤーを引き寄せるときは movePlayer を呼ぶ
   */
  tick(
    dt: number,
    players: readonly AiPlayer[],
    walkable: WalkableFn,
    hitPlayer: (e: EnemySim, p: AiPlayer, power?: number) => void,
    healed: (e: EnemySim, target: EnemySim, amount: number) => void = () => {},
    movePlayer: (playerId: string, x: number, z: number) => boolean = () => false,
    slowPlayer: (playerId: string, sec: number) => void = () => {},
  ): void {
    this.walkable = walkable;
    const ctx: AiContext = {
      players,
      walkable,
      rng: this.rng,
      hitPlayer,
      healed,
      allies: this.list,
      alertPack: (e: EnemySim, id: string) => this.alertPack(e, id),
      summon: (e: EnemySim) => this.summon(e),
      movePlayer,
      slowPlayer,
    };
    // 泳ぐ敵（アギト）は、湖の水の中も動ける
    const swimCtx: AiContext = { ...ctx, walkable: swimWalkable(walkable) };
    for (const e of [...this.list]) {
      if (e.def.nightOnly && this.nightStep(e, dt)) continue;
      if (e.hp > 0) {
        stepEnemy(e, dt, e.def.swims ? swimCtx : ctx);
        if (e.def.cloak) this.updateCloak(e, dt);
        if (e.state === "flee" && e.timer <= 0) this.escape(e);
        continue;
      }
      if (!this.respawn && !e.summoned) continue;
      e.respawnLeft -= dt;
      if (e.respawnLeft > 0) continue;
      if (e.summoned) this.list.splice(this.list.indexOf(e), 1);
      else if (e.def.nightOnly && !this.night) this.vanish(e);
      else this.revive(e);
    }
    this.separate(walkable);
  }

  /**
   * 夜の敵の出入り（夜になると出て、朝になると消える）。ここで済ませたら true（ふつうの計算はしない）。
   * 朝になっても、戦っている途中の敵（追っている・構えている・逃げている）は、倒されるか離れるまで残る
   */
  private nightStep(e: EnemySim, dt: number): boolean {
    if (e.gone) {
      if (this.night) {
        this.revive(e);
        e.gone = false;
      }
      return true;
    }
    if (e.hp > 0) {
      if (this.night || !isPeaceful(e)) return false;
      this.vanish(e);
      return true;
    }
    // 骸骨兵の起き上がり（朝になっていたら、起き上がらずに消える）
    if (e.riseLeft > 0) {
      e.riseLeft -= dt;
      if (e.riseLeft > 0) return true;
      e.riseLeft = 0;
      e.risen = true;
      if (!this.night) {
        this.vanish(e);
        return true;
      }
      e.hp = Math.max(1, Math.round(e.stats.maxHp * e.def.rise!.hpRatio));
      startIdle(e, this.rng);
      return true;
    }
    return false;
  }

  /** 夜の敵を消す（朝になった・戻る時間が朝だった） */
  private vanish(e: EnemySim): void {
    e.gone = true;
    e.hp = 0;
    e.respawnLeft = 0;
    e.riseLeft = 0;
    e.carry = null;
    e.cloaked = false;
    e.attackers.clear();
    startIdle(e, this.rng);
  }

  /** 姿を消す敵の、見えているかどうか。近づくとき・うろつくときは消え、攻撃のとき・逃げるとき・範囲攻撃を受けたあとは見える */
  private updateCloak(e: EnemySim, dt: number): void {
    e.revealLeft = Math.max(0, e.revealLeft - dt);
    e.cloaked = e.revealLeft <= 0 && !e.carry && (e.state === "idle" || e.state === "wander" || e.state === "chase" || e.state === "return");
  }

  /** 盗んだ素材を持って逃げ切った：素材は返らない。いなくなって、しばらくして戻る */
  private escape(e: EnemySim): void {
    e.carry = null;
    e.hp = 0;
    e.respawnLeft = e.def.respawnSec;
    e.state = "idle";
    e.targetId = null;
    e.attackers.clear();
  }

  /** 同じ場所に、HP を満たして戻す */
  private revive(e: EnemySim): void {
    e.respawnLeft = 0;
    e.risen = false;
    e.riseLeft = 0;
    e.carry = null;
    e.revealLeft = 0;
    e.rootLeft = 0;
    e.slowLeft = 0;
    e.discordLeft = 0;
    e.poisonLeft = 0;
    e.poisonOwner = null;
    e.cloaked = false;
    e.x = e.homeX;
    e.z = e.homeZ;
    e.facing = e.homeFacing;
    e.hp = e.stats.maxHp;
    e.pullId = null;
    e.attackers.clear();
    disguise(e);
    startIdle(e, this.rng);
  }

  /** 手下を呼ぶ（呼ぶ敵のまわりに出し、同じ相手を狙わせる）。生きている手下が多すぎるときは呼ばない */
  private summon(from: EnemySim): void {
    const s = from.def.summon;
    if (!s) return;
    const alive = this.list.filter((e) => e.summoned && e.hp > 0).length;
    const n = Math.min(s.count, s.max - alive);
    for (const [x, z] of summonSpots(from, n, this.rng, this.walkable)) {
      const id = `${s.kind}-s${++this.summonCount}`;
      const add = createEnemy({ id, kind: s.kind, level: s.level, x, z, facing: from.facing, camp: from.camp, slot: this.rng() * Math.PI * 2 }, this.rng, true);
      this.applyScale(add);
      add.hp = add.stats.maxHp;
      if (from.targetId) engage(add, from.targetId);
      this.list.push(add);
    }
  }

  /** 呼ばれた手下（マッシドキングの分身）を、すべて消す（倒れた扱い。経験値・ドロップ・胞子はない） */
  dismissSummons(): void {
    for (const e of this.list) {
      if (!e.summoned || e.hp <= 0) continue;
      e.hp = 0;
      e.respawnLeft = SUMMON_REMOVE_SEC;
      e.state = "idle";
      e.targetId = null;
    }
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
      if (a.hp <= 0 || a.gone) continue;
      for (let j = i + 1; j < this.list.length; j++) {
        const b = this.list[j]!;
        if (b.hp <= 0 || b.gone) continue;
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
    return this.list.filter((e) => !e.gone).map((e) => {
      const snap: EnemySnapshot = {
        id: e.id,
        kind: e.kind,
        level: e.level,
        x: roundNet(e.x),
        z: roundNet(e.z),
        facing: roundNet(e.facing),
        act: actOf(e),
        hp: e.hp,
        maxHp: e.stats.maxHp,
      };
      if (e.baseDef.enrage) snap.rage = e.enraged ? 1 : 0;
      if (e.baseDef.ambush) snap.hide = e.hidden ? 1 : 0;
      if (e.baseDef.cloak) snap.hide = e.cloaked ? 1 : 0;
      if (e.baseDef.tail) snap.tail = e.tailing ? 1 : 0;
      return snap;
    });
  }
}

function nudge(e: EnemySim, dx: number, dz: number, walkable: WalkableFn): void {
  if (dx === 0 && dz === 0) return;
  if (walkable(e.x + dx, e.z + dz)) {
    e.x += dx;
    e.z += dz;
  }
}
