import {
  INPUT_BURST,
  INPUT_CATCHUP_QUEUE,
  SIM_DT,
  SIM_TICK_RATE,
  isNight,
  parseDishItem,
  stepMovement,
  type EquipSlot,
  type SkillOutcome,
  type StatOutcome,
  type WalkableFn,
} from "@mmorpg/shared";
import { regenerate, respawn, tickDead } from "./playerVitals.js";
import { poisonPlayer, tickPoison, useItemOn } from "./playerStatus.js";
import { statsWithEquipment, type PlayerSim } from "./playerSim.js";
import { RoomSimBase } from "./roomSimBase.js";

export type { RoomSimOptions } from "./roomSimBase.js";

function isEquipSlot(v: unknown): v is EquipSlot {
  return v === "weapon" || v === "armor";
}

/**
 * 部屋の中の計算のうち、外の大陸と洞窟で同じところ（通信には関わらない）。
 * client から受け取った入力をためておき、tick ごとに shared の移動計算で進める。
 * 攻撃の当たり判定とダメージ、敵の動き、ドロップと入手、経験値、装備の付け外し、毒もここで決める。
 * 出現・復活の場所や、部屋ごとの仕掛け（石碑・鍛冶・宝箱など）は、受け継いだ部屋で決める
 */
export abstract class RoomSim extends RoomSimBase {
  /** 生きている人が、その回の入力を処理したあとに呼ぶ（石碑に触れるなど） */
  protected afterPlayerStep(_id: string, _sim: PlayerSim): void {}

  /** 袋の index 番目の装備を着ける。攻撃力・防御力はすぐ変わる */
  equip(id: string, index: unknown): void {
    const sim = this.players.get(id);
    if (sim && typeof index === "number" && sim.progress.equip(index)) this.equipmentChanged(id, sim);
  }

  /** 装備を外す */
  unequip(id: string, slot: unknown): void {
    const sim = this.players.get(id);
    if (sim && isEquipSlot(slot) && sim.progress.unequip(slot)) this.equipmentChanged(id, sim);
  }

  /**
   * 持ち物を使う（ポーション・アンチドート）。倒れている・使っても意味がない（HP が満タン・毒ではない）・持っていないときは使わない。
   * 使えたら true
   */
  useItem(id: string, item: unknown): boolean {
    const sim = this.players.get(id);
    if (!sim || !useItemOn(sim, item)) return false;
    this.updates.inventoryChanged(id);
    if (parseDishItem(item)) this.equipmentChanged(id, sim);
    return true;
  }

  /** 今の職業のスキルを1つ上げる（パッシブなら強さが変わる）。結果を返す（頼んだ人にだけ知らせる） */
  skillUp(id: string, skill: unknown): SkillOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const out = sim.progress.raiseSkill(skill);
    if (out.ok) this.skillsChanged(id, sim);
    return out;
  }

  /** slot 番目（0 から）の枠に、覚えたアクティブをセットする（null なら外す）。結果を返す */
  skillSlot(id: string, slot: unknown, skill: unknown): SkillOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const out = sim.progress.setSkillSlot(slot, skill);
    if (out.ok) this.updates.equipmentChanged(id);
    return out;
  }

  /** 今の職業のステータスにポイントを振る。結果を返す */
  statAlloc(id: string, add: unknown): StatOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const out = sim.progress.allocStats(add);
    if (out.ok) this.skillsChanged(id, sim);
    return out;
  }

  /** スキル・ステータスが変わった：強さを直し（増えた最大HPのぶんだけ今のHPも増やす。MP は最大値まで）、本人に知らせる */
  protected skillsChanged(id: string, sim: PlayerSim): void {
    const oldMax = sim.stats.maxHp;
    sim.stats = statsWithEquipment(sim.progress);
    if (sim.hp > 0) sim.hp = Math.min(sim.stats.maxHp, sim.hp + Math.max(0, sim.stats.maxHp - oldMax));
    sim.move.mp = Math.min(sim.move.mp, sim.progress.maxMp());
    this.updates.equipmentChanged(id);
  }

  protected equipmentChanged(id: string, sim: PlayerSim): void {
    sim.stats = statsWithEquipment(sim.progress);
    sim.hp = Math.min(sim.hp, sim.stats.maxHp);
    this.updates.equipmentChanged(id);
  }

  /** 名前を変える（確かめ済みの名前を渡す） */
  rename(id: string, name: string): void {
    const progress = this.players.get(id)?.progress;
    if (!progress || progress.name === name) return;
    progress.rename(name);
    this.updates.namesChanged();
  }

  /** 蔦の拘束を振りほどく（拘束する敵がいる部屋だけが受け持つ。ほかの部屋では何もしない） */
  struggle(_id: string): void {}

  /** 決まった間隔で呼び、たまった入力を処理する */
  tick(deltaMs: number): void {
    this.tickCount++;
    const dt = deltaMs / 1000;
    const gained = dt * SIM_TICK_RATE;
    this.enemies.setNight(isNight(this.now()));
    this.enemies.tick(
      dt,
      // 隠密中の人は、敵に見つからない
      this.targets().filter((p) => !this.combat.tree.rogue.isHidden(this.players.get(p.id)!)),
      this.walkable,
      (e, p, power) => {
        p.hp = this.combat.enemyHit(e, p.id, power);
      },
      (e, target, amount) => this.combat.enemyHealed(e, target, amount),
      (id, x, z) => this.pullPlayer(id, x, z),
      (id, sec) => this.slowPlayer(id, sec),
    );
    // ポイズンスポアの雲の中にいる人は毒になる
    for (const id of this.enemies.spores.tick(dt, this.targets())) {
      const sim = this.players.get(id);
      if (sim) poisonPlayer(sim);
    }
    for (const [id, sim] of this.players) {
      if (sim.blessLeft > 0) sim.blessLeft = Math.max(0, sim.blessLeft - dt);
      if (sim.marchLeft > 0) sim.marchLeft = Math.max(0, sim.marchLeft - dt);
      if (sim.progress.tickBuff(dt)) this.equipmentChanged(id, sim);
      if (sim.hp <= 0) {
        // 倒れている間は入力を受け付けず、復活の時間が来たら出現位置で立ち上がる
        if (sim.queue.length > 0) sim.lastSeq = sim.queue[sim.queue.length - 1]!.seq;
        sim.queue.length = 0;
        if (tickDead(sim, dt)) {
          const spot = this.spawnPoint();
          respawn(sim, spot.x, spot.z);
        }
        continue;
      }
      regenerate(sim, dt);
      const poison = tickPoison(sim, dt);
      if (poison > 0) this.combat.poisonHit(id, poison, sim.hp);
      this.combat.tickSlash(id, sim, dt);
      this.combat.tree.tick(id, sim, dt);
      sim.tokens = Math.min(INPUT_BURST, sim.tokens + gained);
      // 入力はまとめて届くが、ふだんは1回に1つずつ進めて動きを滑らかにする
      let steps = sim.queue.length > INPUT_CATCHUP_QUEUE ? 2 : 1;
      while (steps > 0 && sim.tokens >= 1 && sim.queue.length > 0) {
        const input = sim.queue.shift()!;
        // 蔦に拘束されているあいだは、動けず（stepMovement が止める）、攻撃もスキルも使えない
        const held = sim.move.holdLeft > 0;
        stepMovement(sim.move, input, SIM_DT, this.walkableFor(sim));
        sim.move.autoAim = input.aim !== false;
        // スキルは枠の番号で届く。枠にあるスキルの動きとスキルレベルで使う
        const slot = !held && input.skill ? sim.progress.slotSkill(input.skill - 1) : null;
        if (slot) this.combat.skill(id, sim, slot, input.charge ?? 0);
        if (!held && input.attack) this.combat.attack(id, sim);
        sim.tokens -= 1;
        sim.lastSeq = input.seq;
        steps--;
      }
      this.afterPlayerStep(id, sim);
    }
    this.combat.tickShots(dt);
    for (const p of this.drops.tick(dt, this.targets())) {
      this.players.get(p.playerId)?.progress.addItem(p.item, p.count);
      this.updates.inventoryChanged(p.playerId);
      this.pickups.push(p);
    }
  }

  /** その人の入れない場所の判定（結界など、人によって違う場所がある部屋は作り直す） */
  protected walkableFor(_sim: PlayerSim): WalkableFn {
    return this.walkable;
  }

  /** ミストフェアリーの冷たい霧で、動きが sec 秒のあいだ遅くなる（倒れている人は遅くしない。すでに遅いなら長いほうにそろえる） */
  private slowPlayer(id: string, sec: number): void {
    const sim = this.players.get(id);
    if (!sim || sim.hp <= 0) return;
    sim.move.slowLeft = Math.max(sim.move.slowLeft, sec);
  }

  /** 敵の舌に引き寄せられて (x, z) へ動く。倒れている・入れない場所なら動かない */
  private pullPlayer(id: string, x: number, z: number): boolean {
    const sim = this.players.get(id);
    if (!sim || sim.hp <= 0 || !this.walkable(x, z)) return false;
    sim.move.x = x;
    sim.move.z = z;
    return true;
  }
}
