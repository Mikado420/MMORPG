import {
  MAP_PLACES,
  CRAFT_IDS,
  DUNGEON_IDS,
  type DungeonId,
  RECIPE_DEFS,
  isRecipeKnown,
  type RecipeId,
  type BuffSave,
  totalEquipBonus,
  weaponTier,
  ITEM_IDS,
  POIS,
  STELE_IDS,
  JOB_IDS,
  defaultName,
  newPlayerSave,
  type CraftId,
  type EquipSave,
  type EquipSlot,
  type InventoryEntry,
  type ItemId,
  type JobId,
  type LevelSave,
  type PlayerSave,
  type SteleId,
  WIND_SHARDS,
  SHARD_REWARDS,
  copyJobSkills,
  type JobSkillSave,
  copyStats,
  type StatSave,
} from "@mmorpg/shared";

/**
 * 1人ぶんの記録の持ち物（名前、職業ごとのレベル・経験値、持ち物、装備、生産レベル、石碑）と、
 * 読み出す・保存する形に直すところ。書き換える操作は PlayerProgress（server/src/playerProgress.ts）
 */
export class ProgressData {
  name: string;
  job: JobId;
  protected jobs: Record<JobId, LevelSave>;
  protected items = new Map<ItemId, number>();
  protected equipment: Record<EquipSlot, EquipSave | null>;
  /** 外した装備の袋 */
  protected gear: EquipSave[];
  /** 強化に続けて失敗した回数（成功すると 0） */
  enhanceFails: number;
  protected crafts: Record<CraftId, LevelSave>;
  /** レシピ書で覚えたレシピ */
  protected recipes: string[];
  /** 触れた転移の石碑 */
  protected steles: Set<SteleId>;
  /** ゴールド */
  gold: number;
  /** 開けた宝箱の id */
  protected chests: Set<string>;
  /** 場所の id → また使えるようになる時刻（ミリ秒） */
  protected cooldowns: Map<string, number>;
  /** 中ボスを倒したダンジョン */
  protected bosses: Set<DungeonId>;
  /** 見つけた場所の id */
  protected found: Set<string>;
  /** 拾った風の欠片の id */
  protected shards: Set<string>;
  /** もらった風の欠片のごほうび（10・20・30） */
  protected shardRewards: Set<number>;
  /** 古い石の環を解いたか（地下への階段が開いている） */
  protected ringSolved: boolean;
  /** 効いている料理（同時に1つ。残り時間は部屋にいるあいだだけ減る） */
  protected buff: BuffSave | null;
  /** 職業ごとのスキルの育て方 */
  protected skills: Record<JobId, JobSkillSave>;
  /** 職業ごとのステータスの振り方 */
  protected stats: Record<JobId, StatSave>;
  /** まだ保存していない変化があるか */
  dirty = false;

  constructor(save: PlayerSave = newPlayerSave(defaultName())) {
    this.name = save.name;
    this.job = save.job;
    this.jobs = Object.fromEntries(JOB_IDS.map((j) => [j, { ...save.jobs[j] }])) as Record<JobId, LevelSave>;
    for (const { item, count } of save.items) this.items.set(item, count);
    this.equipment = { weapon: copyEquip(save.equipment.weapon), armor: copyEquip(save.equipment.armor) };
    this.gear = save.gear.map((g) => ({ ...g }));
    this.enhanceFails = save.enhanceFails;
    this.crafts = Object.fromEntries(CRAFT_IDS.map((c) => [c, { ...save.crafts[c] }])) as Record<CraftId, LevelSave>;
    this.recipes = [...save.recipes];
    this.steles = new Set(save.steles);
    this.gold = save.gold;
    this.chests = new Set(save.chests);
    this.cooldowns = new Map(Object.entries(save.cooldowns));
    this.bosses = new Set(save.bosses);
    this.found = new Set(save.found);
    this.shards = new Set(save.shards);
    this.shardRewards = new Set(save.shardRewards);
    this.ringSolved = save.ringSolved;
    this.buff = save.buff ? { ...save.buff } : null;
    this.skills = Object.fromEntries(JOB_IDS.map((j) => [j, copyJobSkills(save.skills[j])])) as Record<JobId, JobSkillSave>;
    this.stats = Object.fromEntries(JOB_IDS.map((j) => [j, copyStats(save.stats[j])])) as Record<JobId, StatSave>;
  }

  /** 中ボスを倒したダンジョン（決まった並び順） */
  defeatedBosses(): DungeonId[] {
    return DUNGEON_IDS.filter((d) => this.bosses.has(d));
  }

  /** その宝箱をもう開けたか */
  hasOpened(id: string): boolean {
    return this.chests.has(id);
  }

  /** 開けた宝箱の id（決まった並び順） */
  openedChests(): string[] {
    return POIS.filter((p) => this.chests.has(p.id)).map((p) => p.id);
  }

  /** その場所がまた使えるようになるまでの残り時間（秒。使えるなら 0） */
  cooldownLeft(id: string, now: number): number {
    return Math.max(0, Math.ceil(((this.cooldowns.get(id) ?? 0) - now) / 1000));
  }

  /** まだ待ち時間のある場所と残り時間（秒） */
  cooldownsLeft(now: number): Record<string, number> {
    const out: Record<string, number> = {};
    for (const id of this.cooldowns.keys()) {
      const left = this.cooldownLeft(id, now);
      if (left > 0) out[id] = left;
    }
    return out;
  }

  /** 触れたことのある転移の石碑（決まった並び順） */
  knownSteles(): SteleId[] {
    return STELE_IDS.filter((id) => this.steles.has(id));
  }

  /** 見つけた場所の id（決まった並び順） */
  foundPlaces(): string[] {
    return MAP_PLACES.filter((p) => this.found.has(p.id)).map((p) => p.id);
  }

  /** 拾った風の欠片の id（決まった並び順） */
  collectedShards(): string[] {
    return WIND_SHARDS.filter((s) => this.shards.has(s.id)).map((s) => s.id);
  }

  /** もらった風の欠片のごほうび（決まった並び順） */
  claimedShardRewards(): number[] {
    return SHARD_REWARDS.filter((r) => this.shardRewards.has(r.count)).map((r) => r.count);
  }

  knowsStele(id: SteleId): boolean {
    return this.steles.has(id);
  }

  /** 今の職業のレベル */
  get level(): number {
    return this.jobs[this.job].level;
  }

  /** 今の職業の、今のレベルでたまっている経験値 */
  get exp(): number {
    return this.jobs[this.job].exp;
  }

  /** すべての職業のレベル・経験値（今の職業のぶんも含む） */
  jobLevels(): Record<JobId, LevelSave> {
    return Object.fromEntries(JOB_IDS.map((j) => [j, { ...this.jobs[j] }])) as Record<JobId, LevelSave>;
  }

  count(item: ItemId): number {
    return this.items.get(item) ?? 0;
  }

  /** 持ち物の一覧（決まった並び順。持っていないものは入れない） */
  inventory(): InventoryEntry[] {
    const list: InventoryEntry[] = [];
    for (const item of ITEM_IDS) {
      const count = this.items.get(item);
      if (count) list.push({ item, count });
    }
    return list;
  }

  /** 着けている装備 */
  equipped(slot: EquipSlot): EquipSave | null {
    return this.equipment[slot];
  }

  /** 持っている武器の段階（見た目に使う） */
  weaponTier(): number {
    return weaponTier(this.equipment.weapon?.id);
  }

  /** 装備が足す攻撃力・防御力 */
  equipBonus(): { attack: number; defense: number } {
    return totalEquipBonus(this.equipment);
  }

  /** 生産のレベルと、今のレベルでたまっている経験値 */
  craftLevel(craft: CraftId): LevelSave {
    return { ...this.crafts[craft] };
  }

  /** 使えるレシピ（最初から使えるものと、覚えたもの） */
  knownRecipes(): RecipeId[] {
    return (Object.keys(RECIPE_DEFS) as RecipeId[]).filter((id) => isRecipeKnown(id, this.recipes));
  }

  /** 保存する形に直す */
  toSave(): PlayerSave {
    const save = newPlayerSave(this.name);
    save.job = this.job;
    for (const j of JOB_IDS) save.jobs[j] = { ...this.jobs[j] };
    save.items = this.inventory();
    save.equipment = { weapon: copyEquip(this.equipment.weapon), armor: copyEquip(this.equipment.armor) };
    save.gear = this.gear.map((g) => ({ ...g }));
    save.enhanceFails = this.enhanceFails;
    for (const c of CRAFT_IDS) save.crafts[c] = { ...this.crafts[c] };
    save.recipes = [...this.recipes];
    save.steles = this.knownSteles();
    save.gold = this.gold;
    save.chests = this.openedChests();
    save.bosses = this.defeatedBosses();
    save.found = this.foundPlaces();
    save.shards = this.collectedShards();
    save.shardRewards = this.claimedShardRewards();
    save.ringSolved = this.ringSolved;
    save.buff = this.buff ? { ...this.buff } : null;
    for (const j of JOB_IDS) save.skills[j] = copyJobSkills(this.skills[j]);
    for (const j of JOB_IDS) save.stats[j] = copyStats(this.stats[j]);
    for (const p of POIS) {
      const at = this.cooldowns.get(p.id);
      if (at !== undefined) save.cooldowns[p.id] = at;
    }
    return save;
  }
}

export function copyEquip(e: EquipSave | null): EquipSave | null {
  return e ? { ...e } : null;
}
