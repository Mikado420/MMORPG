import {
  BLESS_ATTACK_MULT,
  BLESS_DAMAGE_TAKEN_MULT,
  CLOAK_AREA_ARC_DEG,
  isStealable,
  enemyGold,
  MELEE_ATTACK_DEFS,
  MELEE_SKILL_DEFS,
  SKILL_DEFS,
  SLASH_HITS,
  SWORD_ATTACK_POWER,
  isBigSkillPower,
  SLASH_HIT_INTERVAL,
  calcDamage,
  enemyExp,
  inBlast,
  RAPID_INTERVAL,
  RAPID_SHOTS,
  isInAttackFan,
  isMeleeJob,
  isWeakPointHit,
  tryStartJobAttack,
  tryStartJobSkill,
  type Element,
  type FanDef,
  type HitEvent,
  type ShotKind,
  type SkillId,
  type SlotSkill,
  tryStartExtSkill,
  skillPowerScale,
  UNYIELDING_HP_RATIO,
  statEvadeChance,
  buffEvade,
  type WalkableFn,
  isRecipeForJob,
  type EnemyDef,
} from "@mmorpg/shared";
import { playSupport } from "./clericSupport.js";
import { ShotSystem } from "./shotSystem.js";
import { TreeSkills, type HitOptions } from "./treeSkills.js";
import type { Drops } from "./drops.js";
import type { PlayerProgress } from "./playerProgress.js";
import type { Enemies, EnemySim } from "./enemies.js";
import { actOf } from "./enemyAi.js";
import { startFlee } from "./enemyNightAi.js";
import { markCombat } from "./playerVitals.js";
import { statsWithEquipment, type PlayerSim } from "./playerSim.js";

/**
 * プレイヤーと敵の攻撃のやりとり（当たり判定・ダメージ・倒したときのドロップと経験値）。
 * 当たった攻撃は覚えておき、配信のたびに takeHits() で取り出す
 */
export class PlayerCombat {
  private hits: HitEvent[] = [];
  private readonly shotSystem: ShotSystem;
  /** スキルツリーのスキル（挑発・受け流しなど）と、その戦いの効果 */
  readonly tree: TreeSkills;

  constructor(
    private enemies: Enemies,
    private drops: Drops,
    private walkable: WalkableFn,
    private players: ReadonlyMap<string, PlayerSim>,
    /** ゴールドが増えた人を知らせる（持ち物を送り直すため） */
    private onGold: (id: string) => void = () => {},
    private rng: () => number = Math.random,
  ) {
    this.shotSystem = new ShotSystem(enemies, players, walkable, (owner, sim, enemy, power, element, magic, area, kind) =>
      this.hitEnemy(owner, sim, enemy, power, element, magic, area, { skill: kind === "fireball" || kind === "rapid" }),
    );
    this.tree = new TreeSkills({
      enemies,
      rng,
      players,
      hit: (id, sim, enemy, power, element, area, opts) => this.hitEnemy(id, sim, enemy, power, element, opts?.magic ?? false, area, { ...opts, skill: !opts?.dot && !opts?.basic }),
      heal: (casterId, targetId, target, amount) => this.healPlayer(casterId, targetId, target, amount),
      guarded: (enemy, playerId, sim) => this.hits.push({ attackerId: enemy.id, targetId: playerId, damage: 0, hp: sim.hp }),
    });
  }

  /** 敵の体当たり・突進がプレイヤーに当たった。当たったあとの HP を返す（power は攻撃力の倍率。なければ敵の決まりの値） */
  enemyHit(enemy: EnemySim, playerId: string, power = enemy.def.power): number {
    const sim = this.players.get(playerId);
    if (!sim) return 0;
    if (this.tree.tryParry(playerId, sim, enemy)) return sim.hp;
    // 敏捷：敵の攻撃を避ける（ダメージ 0）
    const evade = statEvadeChance(sim.progress.statsNow()) + buffEvade(sim.progress.currentBuff());
    if (evade > 0 && this.rng() < evade) {
      markCombat(sim);
      this.hits.push({ attackerId: enemy.id, targetId: playerId, damage: 0, hp: sim.hp, evade: true });
      return sim.hp;
    }
    // 不屈：HP が少ないとき防御力が上がる
    const low = sim.hp <= sim.stats.maxHp * UNYIELDING_HP_RATIO ? 1 + sim.progress.passive("lowHpDefense") : 1;
    const defMult = low * this.tree.cleric.defenseMult(sim);
    const stats = defMult > 1 ? { ...sim.stats, defense: Math.round(sim.stats.defense * defMult) } : sim.stats;
    // 不協和音：攻撃力が下がっている敵
    const weakened = enemy.discordLeft > 0 ? 1 - enemy.discordDown : 1;
    let damage = calcDamage(enemy.stats.attack * power * weakened, enemy.stats.element, stats);
    const taken = this.tree.damageTakenMult(sim);
    if (taken < 1) damage = Math.max(1, Math.round(damage * taken));
    if (sim.blessLeft > 0) damage = Math.max(1, Math.round(damage * BLESS_DAMAGE_TAKEN_MULT));
    // 地の守護精霊が、代わりに受ける
    damage = this.tree.mage.absorb(sim, damage);
    sim.hp = Math.max(0, sim.hp - damage);
    sim.move.dashTime = 0;
    this.tree.rogue.onDamaged(sim);
    markCombat(sim);
    this.hits.push({ attackerId: enemy.id, targetId: playerId, damage, hp: sim.hp });
    this.steal(enemy, playerId, sim);
    return sim.hp;
  }

  /** 回復する（HP を増やし、増えたぶんの数字を出す。倒れている人は回復しない） */
  private healPlayer(casterId: string, targetId: string, target: PlayerSim, amount: number): void {
    if (target.hp <= 0) return;
    const before = target.hp;
    target.hp = Math.min(target.stats.maxHp, target.hp + amount);
    if (target.hp > before) this.hits.push({ attackerId: casterId, targetId, damage: target.hp - before, hp: target.hp, heal: true });
  }

  /** インプ：当たった人の持ち物から素材を1個盗んで、逃げ始める（盗める素材がなければ盗まない） */
  private steal(enemy: EnemySim, playerId: string, sim: PlayerSim): void {
    if (!enemy.def.steal || enemy.carry || sim.hp <= 0) return;
    const stock = sim.progress.inventory().filter((e) => isStealable(e.item));
    if (stock.length === 0) return;
    const item = stock[Math.floor(this.rng() * stock.length)]!.item;
    if (!sim.progress.removeItem(item, 1)) return;
    this.onGold(playerId);
    enemy.carry = { item, victimId: playerId };
    startFlee(enemy);
  }

  /** 盗んだインプを倒した：素材を持ち主に返す（持ち主が部屋にいなければ、その場に落とす） */
  private returnStolen(enemy: EnemySim): void {
    const carry = enemy.carry;
    if (!carry) return;
    enemy.carry = null;
    const victim = this.players.get(carry.victimId);
    if (victim) {
      victim.progress.addItem(carry.item, 1);
      this.onGold(carry.victimId);
      return;
    }
    this.drops.spawn(enemy.x, enemy.z, [{ item: carry.item, chance: 1, min: 1, max: 1 }]);
  }

  /** 毒で HP が減った（数字を出すため、当たった攻撃と同じ知らせに入れる。hp は減ったあとの HP） */
  poisonHit(playerId: string, damage: number, hp: number): void {
    this.hits.push({ attackerId: "poison", targetId: playerId, damage, hp, poison: true });
  }

  /** 敵が仲間の敵を回復した（回復の数字を出すため、当たった攻撃と同じ知らせに入れる） */
  enemyHealed(enemy: EnemySim, target: EnemySim, amount: number): void {
    this.hits.push({ attackerId: enemy.id, targetId: target.id, damage: amount, hp: target.hp, heal: true });
  }

  /** 斬り払いの2回目以降を、時間が来たら斬る（tick ごとに呼ぶ） */
  tickSlash(id: string, sim: PlayerSim, dt: number): void {
    if (sim.slashHitsLeft <= 0) return;
    sim.slashTimer -= dt;
    if (sim.slashTimer > 0) return;
    sim.slashHitsLeft--;
    if (sim.progress.job === "hunter") {
      // 速射の2本目以降
      sim.slashTimer += RAPID_INTERVAL;
      this.launch(id, sim, "rapid", sim.skillScale);
      return;
    }
    sim.slashTimer += SLASH_HIT_INTERVAL;
    if (isMeleeJob(sim.progress.job)) {
      const job = sim.progress.job;
      if (sim.slashAttack) this.fanHit(id, sim, MELEE_ATTACK_DEFS[job], 1, false);
      else this.fanHit(id, sim, MELEE_SKILL_DEFS[job][sim.lastSkill].fan, sim.skillScale, true);
      return;
    }
    this.skillHit(id, sim, 1);
  }

  /** 剣闘士・盗賊の攻撃：扇形に1回斬る。残りの回数があれば、時間が来たら tickSlash が斬る */
  private meleeStart(id: string, sim: PlayerSim, def: FanDef, attack: boolean): void {
    this.fanHit(id, sim, def, attack ? 1 : sim.skillScale, !attack);
    sim.slashAttack = attack;
    sim.slashHitsLeft = def.hits - 1;
    sim.slashTimer = def.hitInterval;
  }

  /** scale は威力の倍率（スキルレベルで上がる） */
  private fanHit(id: string, sim: PlayerSim, def: FanDef, scale: number, skill: boolean): void {
    const { x, z, facing } = sim.move;
    const area = def.arcDeg >= CLOAK_AREA_ARC_DEG;
    for (const enemy of [...this.enemies.alive(area)]) {
      if (isInAttackFan(x, z, facing, enemy, def.range, def.arcDeg)) this.hitEnemy(id, sim, enemy, def.power * scale, "none", false, area, { skill });
    }
  }

  /** 跳躍斬り：着地点の周りの敵すべてに当てる */
  private leapHit(id: string, sim: PlayerSim, power: number, radius: number): void {
    for (const enemy of inBlast(sim.move.x, sim.move.z, radius, [...this.enemies.alive(true)])) {
      if (enemy.hp > 0) this.hitEnemy(id, sim, enemy, power * sim.skillScale, "none", false, true, { skill: true });
    }
  }

  /**
   * スキル（MP・待ち時間の判定と、踏み込み・瞬間移動の移動は client と同じ式。当たりとダメージは server が決める）。
   * 剣士は斬る、魔道士は火球を撃つ（瞬間移動は移るだけ）。level はスキルレベル（威力が上がる）
   */
  skill(id: string, sim: PlayerSim, slot: SlotSkill, charge = 0): void {
    if (slot.ext) {
      // スキルツリーの新しいスキル（待ち時間は sim.tree が持つ）
      const from = { x: sim.move.x, z: sim.move.z };
      if (!tryStartExtSkill(sim.move, slot.ext, this.tree.cooldownLeft(sim, slot.ext), this.enemies.alive(), this.walkable)) return;
      sim.skillCount++;
      if (slot.ext !== "stealth") this.tree.rogue.onAct(sim, true);
      this.tree.cast(id, sim, slot.ext, slot.level, charge, from);
      return;
    }
    const skill = slot.impl;
    const level = slot.level;
    const job = sim.progress.job;
    if (!tryStartJobSkill(job, sim.move, skill, this.enemies.alive(), this.walkable)) return;
    sim.skillCount++;
    this.tree.rogue.onAct(sim, true);
    sim.lastSkill = skill;
    sim.skillScale = skillPowerScale(level);
    if (isMeleeJob(job)) {
      const def = MELEE_SKILL_DEFS[job][skill];
      if (def.kind === "fan") this.meleeStart(id, sim, def.fan, false);
      else if (def.kind === "leap") this.leapHit(id, sim, def.fan.power, def.radius);
      return;
    }
    if (job === "mage") {
      if (skill === 1) this.launch(id, sim, "fireball", sim.skillScale);
      return;
    }
    if (job === "cleric") {
      // 演奏：自分と周りの人を回復する・攻撃力を上げる
      const mods = this.tree.cleric.mods(sim, this.tree.cleric.beginPlay(sim));
      playSupport(id, sim, skill, this.players, this.hits, mods, (p) => this.tree.cleric.giveGrace(sim, p));
      return;
    }
    if (job === "hunter") {
      if (skill === 1) {
        // 速射：1本目はすぐ、残りは tickSlash が間をあけて撃つ
        this.launch(id, sim, "rapid", sim.skillScale);
        sim.slashHitsLeft = RAPID_SHOTS - 1;
        sim.slashTimer = RAPID_INTERVAL;
      } else {
        this.launch(id, sim, "backstep", sim.skillScale);
      }
      return;
    }
    sim.slashAttack = false;
    this.skillHit(id, sim, skill);
    if (skill === 1) {
      sim.slashHitsLeft = SLASH_HITS - 1;
      sim.slashTimer = SLASH_HIT_INTERVAL;
    }
  }

  /** 通常攻撃（client と同じ式で向きを補正し、剣士は扇形に入った敵すべてに、魔道士は魔力弾を撃つ） */
  attack(id: string, sim: PlayerSim): void {
    const job = sim.progress.job;
    if (!tryStartJobAttack(job, sim.move, this.enemies.alive())) return;
    sim.attackCount++;
    this.tree.rogue.onAct(sim, false);
    this.tree.quickenAttack(sim);
    if (job === "mage" || job === "hunter" || job === "cleric") {
      this.launch(id, sim, job === "mage" ? "bolt" : job === "hunter" ? "arrow" : "sonic", sim.progress.attackScale());
      return;
    }
    if (isMeleeJob(job)) {
      this.meleeStart(id, sim, MELEE_ATTACK_DEFS[job], true);
      return;
    }
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.enemies.alive()]) {
      if (isInAttackFan(x, z, facing, enemy)) {
        this.hitEnemy(id, sim, enemy, SWORD_ATTACK_POWER);
        this.tree.flameBonus(id, sim, enemy);
      }
    }
  }

  /** 魔法の弾を、向いている方へ撃ち出す（飛ばすのは tickShots） */
  private launch(id: string, sim: PlayerSim, kind: ShotKind, scale: number): void {
    this.shotSystem.launch(id, sim, kind, scale);
  }

  /** 飛んでいる弾を進める（tick ごとに呼ぶ） */
  tickShots(dt: number): void {
    this.shotSystem.tick(dt);
  }

  /** その人が撃った、飛んでいる弾をすべて消す（部屋を出たとき） */
  clearShots(owner: string): void {
    this.shotSystem.clear(owner);
  }

  /** 飛んでいる弾の数（テスト用） */
  get shotCount(): number {
    return this.shotSystem.count;
  }

  /** 当たった攻撃を、取り出さずに見る（テスト用） */
  peekHits(): readonly HitEvent[] {
    return this.hits;
  }

  /** 前回呼んでから当たった攻撃を取り出す（配信のたびに呼ぶ） */
  takeHits(): HitEvent[] {
    const hits = this.hits;
    this.hits = [];
    return hits;
  }

  /** スキルの1回ぶんの斬り。扇形に入った敵すべてにダメージを与える */
  private skillHit(id: string, sim: PlayerSim, skill: SkillId): void {
    const def = SKILL_DEFS[skill];
    const { x, z, facing } = sim.move;
    for (const enemy of [...this.enemies.alive()]) {
      if (isInAttackFan(x, z, facing, enemy, def.range, def.arcDeg)) this.hitEnemy(id, sim, enemy, def.power * sim.skillScale, "none", false, false, { skill: true });
    }
  }

  /** 魔法が跳ね返された：撃った人が damage を受ける（跳ね返しでは倒れない。HP は 1 より下がらない）。敵は撃った人を狙う */
  private reflectMagic(id: string, sim: PlayerSim, enemy: EnemySim, damage: number): void {
    const back = Math.min(Math.max(1, Math.round(damage)), Math.max(0, sim.hp - 1));
    sim.hp -= back;
    sim.move.dashTime = 0;
    markCombat(sim);
    this.hits.push({ attackerId: enemy.id, targetId: id, damage: back, hp: sim.hp, reflect: true });
    this.enemies.provoke(enemy, id);
  }

  /** レベルが上がったあとの強さに直す。増えた最大HPのぶんだけ、今のHPも増やす（倒れているときは増やさない） */
  private refreshStats(sim: PlayerSim): void {
    const oldMax = sim.stats.maxHp;
    sim.stats = statsWithEquipment(sim.progress);
    if (sim.hp > 0) sim.hp = Math.min(sim.stats.maxHp, sim.hp + Math.max(0, sim.stats.maxHp - oldMax));
  }

  /**
   * プレイヤーの攻撃1回ぶんを敵に当てる。倒したら、アイテムを落とし、経験値を配る。
   * 弱点（遺跡の番人の背中）が出ているときに背中側から当てると、ダメージが増える
   */
  private hitEnemy(
    id: string,
    sim: PlayerSim,
    enemy: EnemySim,
    power: number,
    element: Element = "none",
    magic = false,
    area = false,
    opts: HitOptions = {},
  ): void {
    // 血の昂ぶりの間は、近接の攻撃に火属性が付く
    if (element === "none" && sim.tree.surgeLeft > 0 && !magic) element = "fire";
    const lore = element !== "none" ? 1 + sim.progress.passive("elementPower") : 1;
    const bless = (sim.blessLeft > 0 ? BLESS_ATTACK_MULT : 1) * this.tree.attackMult(sim) * lore;
    const weak = isWeakPointHit(enemy.def, actOf(enemy), enemy.facing, enemy.x, enemy.z, sim.move.x, sim.move.z);
    const ignore = opts.ignoreDefense ?? 0;
    // 不協和音：防御力が下がっている敵
    const defense = enemy.stats.defense * (enemy.discordLeft > 0 ? 1 - enemy.discordDown : 1) * (1 - ignore);
    const target = defense !== enemy.stats.defense ? { ...enemy.stats, defense: Math.round(defense) } : enemy.stats;
    // ステータス：近接は筋力、弓は器用、魔法・演奏は知力（魔法剣の技は筋力と知力の大きい方）で強くなる
    const stat = sim.progress.statPower(opts.magicSword);
    let damage = calcDamage(sim.stats.attack * power * bless * stat, element, target);
    // 水晶スライム：魔法は跳ね返す（敵にはダメージなし）。物理には弱い
    const reflect = enemy.def.reflect;
    if (reflect && magic) {
      this.reflectMagic(id, sim, enemy, damage * reflect.ratio);
      return;
    }
    if (reflect) damage = Math.max(1, Math.round(damage * reflect.physical));
    if (weak) damage = Math.round(damage * enemy.def.weakPoint!.mult);
    // 盗賊・狩人：遠い敵・獣の倍率と、会心（器用の会心率とスキル）
    const { mult, crit } = this.tree.rogue.hitMult(sim, enemy, weak, opts);
    damage = Math.max(1, Math.round(damage * mult));
    // 難破船の亡霊：魔法と、属性のある攻撃（光など）以外の物理ダメージは減る
    const resist = enemy.def.physicalMult;
    if (resist !== undefined && !magic && element === "none") damage = Math.max(1, Math.round(damage * resist));
    // 姿を消す敵（インプ）は、範囲攻撃に当たると、しばらく姿が見える
    if (area && enemy.def.cloak) {
      enemy.revealLeft = enemy.def.cloak.revealSec;
      enemy.cloaked = false;
    }
    const killed = this.enemies.damage(enemy, damage, id, element);
    markCombat(sim);
    this.tree.rogue.afterHit(id, sim, enemy, opts);
    // 吸血の刃：与えたダメージの一部を回復する
    const drain = sim.progress.passive("vampiric");
    if (drain > 0 && sim.hp > 0) sim.hp = Math.min(sim.stats.maxHp, sim.hp + Math.max(1, Math.round(damage * drain)));
    this.hits.push({ attackerId: id, targetId: enemy.id, damage, hp: enemy.hp, ...(weak ? { weak: true as const } : {}), ...(crit ? { crit: true as const } : {}), ...this.skillMark(sim, power, element, opts) });
    if (!killed) return;
    this.drops.spawn(enemy.x, enemy.z, enemy.def.drops);
    this.returnStolen(enemy);
    // ダメージを与えた全員に経験値を配る
    const exp = enemyExp(enemy.kind, enemy.level);
    const gold = enemyGold(enemy.kind, enemy.level);
    for (const pid of enemy.attackers) {
      const progress = this.players.get(pid)?.progress;
      if (!progress) continue;
      const ups = progress.gainExp(exp);
      const sim = this.players.get(pid);
      // レシピ書（ミストドラゴンなど）：まだ覚えていないものを覚える
      if (this.learnDroppedBooks(enemy.def.recipeDrops, progress)) this.onGold(pid);
      if (ups > 0 && sim) this.refreshStats(sim);
      if (gold > 0) {
        progress.addGold(gold);
        this.onGold(pid);
      }
    }
  }

  /** スキルで当てた攻撃の印（client が、大きい数字・短く止める・光を出すために使う） */
  private skillMark(sim: PlayerSim, power: number, element: Element, opts: HitOptions): Pick<HitEvent, "skill" | "element"> {
    if (!opts.skill) return {};
    return { skill: isBigSkillPower(sim.progress.job, power) ? 2 : 1, ...(element !== "none" ? { element } : {}) };
  }

  /** 倒した敵のレシピ書を覚える。1つでも覚えたら true */
  private learnDroppedBooks(rules: EnemyDef["recipeDrops"], progress: PlayerProgress): boolean {
    let learned = false;
    for (const rule of rules ?? []) {
      if (this.rng() >= rule.chance) continue;
      const id = rule.books.find((b) => (!rule.ownJob || isRecipeForJob(b, progress.job)) && progress.learnRecipe(b));
      if (id) learned = true;
    }
    return learned;
  }
}
