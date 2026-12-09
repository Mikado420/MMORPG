import {
  CAVE_CHEST_RANGE,
  CAVE_EXIT_RANGE,
  DUNGEON_LAYOUTS,
  caveScale,
  expandCamps,
  isRecipeForJob,
  mapWalkable,
  type CaveLeaveFailReason,
  type CaveStatusMessage,
  type ChestMessage,
  type DungeonLayout,
  type InventoryEntry,
  type WalkableFn,
} from "@mmorpg/shared";
import { FloorTraps } from "./floorTraps.js";
import type { PlayerProgress } from "./playerProgress.js";
import type { PlayerSim } from "./playerSim.js";
import { RoomSim, type RoomSimOptions } from "./roomSim.js";

/**
 * ダンジョン（D1 ゴブリンの洞窟・D2 湖底の遺跡・D3 古樹の根の迷宮）の中の計算（通信には関わらない）。入った人たちだけの専用の空間。
 * 共通の計算（移動・攻撃・敵・ドロップ）は RoomSim。ここでは、入口での出現・復活、
 * 人数に合わせた敵の強さ、中ボスを倒したあとの宝箱と帰り道、出口、中ボスを倒した記録を受け持つ。地図や宝箱の中身は layout で決まる。
 * D2 の仕掛け扉・床の仕掛けは、受け継いだ RuinSim が、D3 のマッシドキングの胞子撒き・分身は RootSim が、D4 の大樹の守護神の技は GuardianSim が受け持つ。
 * 倒された敵は戻ってこない。誰もいなくなったら、部屋（CaveRoom）がこの計算ごと作り直す
 */
export class CaveSim extends RoomSim {
  /** 中ボスを倒したか */
  cleared = false;
  /** 宝箱を開けた人（合言葉。入り直しても2回は開けられない） */
  private opened = new Set<string>();
  /** 入っている人の id → 合言葉（宝箱を開けた人を覚えるのに使う） */
  private keys = new Map<string, string>();
  /** 洞窟の様子を送り直す人 */
  private statusDirty = new Set<string>();
  private chestResults: Array<[string, ChestMessage]> = [];

  /**
   * @param layout ダンジョンの中の決まり（なければ D1 ゴブリンの洞窟）
   * @param walkable 入れる場所の判定（なければ layout の地図のまま。D2 は扉の開き具合で変わる）
   */
  constructor(
    options: RoomSimOptions = {},
    protected readonly layout: DungeonLayout = DUNGEON_LAYOUTS.d1,
    walkable: WalkableFn = (x, z) => mapWalkable(layout.map, x, z),
  ) {
    super(walkable, options, expandCamps(layout.camps), false);
    this.enemies.setScale(this.scaleFor(1));
    // ボスのいないダンジョン（草原の小さな洞穴）は、入ったときから宝箱を開けられる
    this.cleared = !layout.boss;
  }

  /** 人数に合わせた敵の強さの倍率（守護神の戦いの場は guardianScale） */
  protected scaleFor(players: number): { hp: number; attack: number } {
    return caveScale(players);
  }

  /** 入口の、少しずらした場所 */
  protected spawnPoint(): { x: number; z: number } {
    const { x: sx, z: sz, radius } = this.layout.start;
    const a = this.rng() * Math.PI * 2;
    const r = Math.sqrt(this.rng()) * radius;
    const x = sx + Math.sin(a) * r;
    const z = sz + Math.cos(a) * r;
    return this.walkable(x, z) ? { x, z } : { x: sx, z: sz };
  }

/** 入室させる。key はその人の合言葉（宝箱を開けたかを覚える） */
  override addPlayer(id: string, at?: { x: number; z: number }, progress?: PlayerProgress, key: string = id): void {
    super.addPlayer(id, at, progress);
    this.keys.set(id, key);
    this.statusDirty.add(id);
    this.enemies.setScale(this.scaleFor(this.size));
  }

  override removePlayer(id: string): void {
    super.removePlayer(id);
    this.keys.delete(id);
    this.statusDirty.delete(id);
    this.enemies.setScale(this.scaleFor(Math.max(1, this.size)));
  }

  /** その人の合言葉を覚える（入室のあとに呼ぶ） */
  setKey(id: string, key: string): void {
    if (this.keys.has(id)) this.keys.set(id, key);
  }

  override tick(deltaMs: number): void {
    super.tick(deltaMs);
    if (!this.cleared && this.enemies.all().some((e) => e.def.boss && e.hp <= 0)) {
      this.cleared = true;
      // その場にいた全員（倒れている人も）が、中ボスを倒したことになる
      for (const sim of this.players.values()) sim.progress.recordBoss(this.layout.id);
      this.markAllStatus();
    }
  }

  /** 中ボスを倒したあと、宝箱に触れたら開ける（1人1回。中身はその人だけに入る） */
  protected override afterPlayerStep(id: string, sim: PlayerSim): void {
    if (!this.cleared) return;
    const key = this.keys.get(id) ?? id;
    if (this.opened.has(key)) return;
    const chest = this.layout.chest;
    if (Math.hypot(sim.move.x - chest.x, sim.move.z - chest.z) > CAVE_CHEST_RANGE) return;
    this.opened.add(key);
    // 倒したあとに入ってきた仲間も、宝箱を開ければ倒したことになる
    if (this.layout.boss) sim.progress.recordBoss(this.layout.id);
    this.chestResults.push([id, this.openChest(sim.progress)]);
    this.updates.inventoryChanged(id);
    this.updates.equipmentChanged(id);
    this.statusDirty.add(id);
  }

  /** 宝箱の中身を渡す。素材と、まだ覚えていないレシピ書を1つ（覚えたレシピは鍛冶で使える） */
  private openChest(progress: PlayerProgress): ChestMessage {
    const items: InventoryEntry[] = [];
    for (const rule of this.layout.chestLoot) {
      if (this.rng() >= rule.chance) continue;
      const count = rule.min + Math.floor(this.rng() * (rule.max - rule.min + 1));
      progress.addItem(rule.item, count);
      items.push({ item: rule.item, count });
    }
    // 自分の職業で使えるレシピ書を先に渡す（上位の武器は職業ごとにあるので）
    const books = this.layout.recipeBooks;
    const ordered = [...books.filter((id) => isRecipeForJob(id, progress.job)), ...books.filter((id) => !isRecipeForJob(id, progress.job))];
    const recipe = ordered.find((id) => progress.learnRecipe(id));
    return { type: "chest", items, ...(recipe ? { recipe } : {}) };
  }

  /** 外に出られるか（出口のそば、または中ボスを倒したあとの帰り道の光のそば）。出られないときは理由 */
  leaveCheck(id: string): CaveLeaveFailReason | null {
    const sim = this.players.get(id);
    if (!sim || sim.hp <= 0) return "dead";
    const { x, z } = sim.move;
    const { exit, bossExit } = this.layout;
    if (Math.hypot(x - exit.x, z - exit.z) <= CAVE_EXIT_RANGE) return null;
    if (this.cleared && Math.hypot(x - bossExit.x, z - bossExit.z) <= CAVE_EXIT_RANGE) return null;
    return "far";
  }

  /** 床の仕掛け（D2 の番人・D3 のマッシドキングが使う）を、この部屋につないで作る */
  protected createFloorTraps(): FloorTraps {
    return new FloorTraps({
      enemies: () => this.enemies.all(),
      targets: () => this.targets(),
      walkable: (x, z) => this.walkable(x, z),
      rng: () => this.rng(),
      hit: (owner, id, power) => this.combat.enemyHit(owner, id, power),
      spores: (x, z, radius, sec) => this.enemies.spores.addAt(x, z, radius, sec),
      changed: () => this.markAllStatus(),
    });
  }

  /** 部屋の全員に、洞窟の様子を送り直す（扉が開いた・床の仕掛けが動いたなど） */
  protected markAllStatus(): void {
    for (const id of this.players.keys()) this.statusDirty.add(id);
  }

  /** 洞窟の様子に足すもの（D2 の扉・床の仕掛け） */
  protected statusExtra(): Partial<CaveStatusMessage> {
    return {};
  }

  /** 前回呼んでから、洞窟の様子が変わった人と、その人に送る様子を取り出す */
  takeStatusUpdates(): Array<[string, CaveStatusMessage]> {
    const list: Array<[string, CaveStatusMessage]> = [];
    for (const id of this.statusDirty) {
      const key = this.keys.get(id) ?? id;
      const msg: CaveStatusMessage = { type: "cave", cleared: this.cleared, opened: this.opened.has(key), ...this.statusExtra() };
      if (this.cleared && this.layout.boss) msg.bosses = this.players.get(id)?.progress.defeatedBosses() ?? [];
      list.push([id, msg]);
    }
    this.statusDirty.clear();
    return list;
  }

  /** 前回呼んでから宝箱を開けた人と、手に入れたもの */
  takeChestResults(): Array<[string, ChestMessage]> {
    const list = this.chestResults;
    this.chestResults = [];
    return list;
  }
}
