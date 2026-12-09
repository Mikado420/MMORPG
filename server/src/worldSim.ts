import {
  findablePlacesNear,
  ENHANCE_RANGE_SLACK,
  FOREST_NPCS,
  NPCS,
  NPC_CONFIG,
  npcSpot,
  shopAt,
  type PoiStateMessage,
  type ShardClaimResultMessage,
  type ShardResultMessage,
  type ShopId,
  type ShopOutcome,
  PLAZA_X,
  PLAZA_Z,
  barrierOpen,
  barrierPushOut,
  isWalkable,
  withBarrier,
  type WalkableFn,
  type BrewFinishOutcome,
  type BrewStartOutcome,
  type CookFinishOutcome,
  type CookStartOutcome,
  type CraftFinishOutcome,
  type CraftStartOutcome,
  type EnhanceOutcome,
  type EquipSlot,
  type JobChangeOutcome,
  type NpcRole,
  type SkillOutcome,
  type StatOutcome,
} from "@mmorpg/shared";
import { CraftSessions } from "./craftSession.js";
import { CookSessions } from "./cookSession.js";
import { BrewSessions } from "./brewSession.js";
import { claimShardReward, pickShard } from "./shardActions.js";
import { PoiSessions, type PoiReply, type PoiResultOutcome } from "./poiActions.js";
import { spawnPoint } from "./playerVitals.js";
import type { SteleUpdate } from "./playerUpdates.js";
import { RoomSim, type RoomSimOptions } from "./roomSim.js";
import { touchSteles, warp, type WarpOutcome } from "./steleTravel.js";
import { applyJobChange, type PlayerSim } from "./playerSim.js";

export type WorldSimOptions = RoomSimOptions;

function isEquipSlot(v: unknown): v is EquipSlot {
  return v === "weapon" || v === "armor";
}

/**
 * 第1大陸の部屋の中の計算（通信には関わらない）。
 * 共通の計算（移動・攻撃・敵・ドロップ）は RoomSim。ここでは、王都での出現・復活、
 * 鍛冶屋の親方での鍛冶と強化、転移の石碑を受け持つ
 */
export class WorldSim extends RoomSim {
  private crafts: CraftSessions;
  private cooks: CookSessions;
  private brews: BrewSessions;
  private pois: PoiSessions;
  /** 結界が閉じている人の判定（人ごとに作らず使い回す） */
  private closedWalkable: WalkableFn;

  /** @param heights 地形の高さデータ（入れない場所の判定に使う） */
  constructor(heights: Float32Array, options: WorldSimOptions = {}) {
    super((x, z, fx, fz) => isWalkable(heights, x, z, fx, fz), options, undefined);
    this.closedWalkable = withBarrier(this.walkable, []);
    this.crafts = new CraftSessions(this.now);
    this.cooks = new CookSessions(this.now);
    this.brews = new BrewSessions(this.now);
    this.pois = new PoiSessions(this.now, this.rng);
  }

  /** 王都の転移の石碑の前（出現位置のまわり）に、少しずらして置く（入れない場所なら中心に置く） */
  protected spawnPoint(): { x: number; z: number } {
    return spawnPoint(this.walkable);
  }

  /** 聖域の結界：中ボス3体の記録がない人は、結界の円の中に入れない */
  protected override walkableFor(sim: PlayerSim): WalkableFn {
    return barrierOpen(sim.progress.defeatedBosses()) ? this.walkable : this.closedWalkable;
  }

  protected afterPlayerStep(id: string, sim: PlayerSim): void {
    // 瞬間移動などで結界の中に入り込んだ人は、外へ出す
    const out = barrierPushOut(sim.move.x, sim.move.z, sim.progress.defeatedBosses());
    if (out) {
      sim.move.x = out.x;
      sim.move.z = out.z;
    }
    const learned = touchSteles(sim);
    if (learned) this.updates.steleLearned(id, learned);
    if (sim.progress.discover(findablePlacesNear(sim.move.x, sim.move.z)).length > 0) this.updates.placeFound(id);
  }

  protected onPlayerRemoved(id: string): void {
    this.crafts.cancel(id);
    this.cooks.cancel(id);
    this.brews.cancel(id);
    this.pois.cancel(id);
  }

  /** 生きていて、(x, z) から range（m）以内にいる人の id */
  idsNear(x: number, z: number, range: number): string[] {
    const list: string[] = [];
    for (const [id, sim] of this.players) {
      if (Math.hypot(sim.move.x - x, sim.move.z - z) <= range) list.push(id);
    }
    return list;
  }

  /** 鍛冶を始める（鍛冶屋の親方の近くで）。結果を返す（頼んだ人にだけ知らせる） */
  craftStart(id: string, recipe: unknown, count: unknown): CraftStartOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, reason: "dead" };
    return this.crafts.start(id, sim.progress, this.nearNpc("smith", sim.move.x, sim.move.z), recipe, count);
  }

  /** ミニゲームの成績を受け取って作る。作ったら持ち物・装備を送り直す */
  craftFinish(id: string, scores: unknown): CraftFinishOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) {
      this.crafts.cancel(id);
      this.cooks.cancel(id);
    this.brews.cancel(id);
      return { ok: false, reason: "dead" };
    }
    const out = this.crafts.finish(id, sim.progress, this.nearNpc("smith", sim.move.x, sim.move.z), scores);
    if (out.ok) {
      this.updates.inventoryChanged(id);
      this.equipmentChanged(id, sim);
    }
    return out;
  }

  /** 料理を始める（調理場の料理人の近くで）。結果を返す（頼んだ人にだけ知らせる） */
  cookStart(id: string, recipe: unknown, count: unknown): CookStartOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, reason: "dead" };
    return this.cooks.start(id, sim.progress, this.nearNpc("cook", sim.move.x, sim.move.z), recipe, count);
  }

  /** 火加減のミニゲームの成績を受け取って作る。作ったら持ち物・経験値を送り直す */
  cookFinish(id: string, scores: unknown): CookFinishOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) {
      this.cooks.cancel(id);
    this.brews.cancel(id);
      return { ok: false, reason: "dead" };
    }
    const out = this.cooks.finish(id, sim.progress, this.nearNpc("cook", sim.move.x, sim.move.z), scores);
    if (out.ok) {
      this.updates.inventoryChanged(id);
      this.equipmentChanged(id, sim);
    }
    return out;
  }

  /** 調合を始める（調合室の調合師の近くで）。結果を返す（頼んだ人にだけ知らせる） */
  brewStart(id: string, recipe: unknown, count: unknown): BrewStartOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, reason: "dead" };
    return this.brews.start(id, sim.progress, this.nearAlchemist(sim.move.x, sim.move.z), recipe, count);
  }

  /** 色合わせのミニゲームの成績を受け取って作る。作ったら持ち物・経験値を送り直す */
  brewFinish(id: string, scores: unknown): BrewFinishOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) {
      this.brews.cancel(id);
      return { ok: false, reason: "dead" };
    }
    const out = this.brews.finish(id, sim.progress, this.nearAlchemist(sim.move.x, sim.move.z), scores);
    if (out.ok) {
      this.updates.inventoryChanged(id);
      this.updates.equipmentChanged(id);
    }
    return out;
  }

  /** 王都か森の村の調合室の調合師に話しかけられる距離にいるか */
  private nearAlchemist(x: number, z: number): boolean {
    return [...NPCS, ...FOREST_NPCS].some((n) => {
      if (n.role !== "alchemist") return false;
      const s = npcSpot(n);
      return Math.hypot(s.x - x, s.z - z) <= NPC_CONFIG.talkRange + ENHANCE_RANGE_SLACK;
    });
  }

  /** 鍛冶屋の親方の近くで、着けている装備を強化する。結果を返す（頼んだ人にだけ知らせる） */
  enhance(id: string, slot: unknown): EnhanceOutcome | null {
    const sim = this.players.get(id);
    if (!sim || !isEquipSlot(slot) || sim.hp <= 0) return null;
    if (!this.nearNpc("smith", sim.move.x, sim.move.z)) return { ok: false, reason: "far" };
    const out = sim.progress.enhance(slot, this.rng());
    if (out.ok) {
      this.updates.inventoryChanged(id);
      this.equipmentChanged(id, sim);
    }
    return out;
  }

  /** その役割の NPC（鍛冶屋の親方・転職所の神官）に話しかけられる距離にいるか（歩いてずれるぶんを少し許す） */
  private nearNpc(role: NpcRole, x: number, z: number): boolean {
    const npc = NPCS.find((n) => n.role === role);
    if (!npc) return false;
    const s = npcSpot(npc);
    return Math.hypot(s.x - x, s.z - z) <= NPC_CONFIG.talkRange + ENHANCE_RANGE_SLACK;
  }

  /**
   * 転職所の神官の近くで、職業を変える。結果を返す（頼んだ人にだけ知らせる）。
   * 変えられたら、レベル・経験値は職業ごとのものに切り替わり、装備は新しい職業に合わせて入れ替わる
   */
  changeJob(id: string, job: unknown): JobChangeOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, reason: "dead" };
    if (!this.nearNpc("priest", sim.move.x, sim.move.z)) return { ok: false, reason: "far" };
    const out = sim.progress.changeJob(job);
    if (out.ok) {
      applyJobChange(sim);
      this.updates.equipmentChanged(id);
    }
    return out;
  }

  /** 転職所の神官の近くで、お金を払って今の職業のスキルを全部振り直す。結果を返す（頼んだ人にだけ知らせる） */
  skillReset(id: string): SkillOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, action: "reset", reason: "dead" };
    if (!this.nearNpc("priest", sim.move.x, sim.move.z)) return { ok: false, action: "reset", reason: "far" };
    const out = sim.progress.resetSkills();
    if (out.ok) {
      this.skillsChanged(id, sim);
      this.updates.inventoryChanged(id);
    }
    return out;
  }

  /** 転職所の神官の近くで、お金を払って今の職業のステータスを全部振り直す。結果を返す（頼んだ人にだけ知らせる） */
  statReset(id: string): StatOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { ok: false, action: "reset", reason: "dead" };
    if (!this.nearNpc("priest", sim.move.x, sim.move.z)) return { ok: false, action: "reset", reason: "far" };
    const out = sim.progress.resetStats();
    if (out.ok) {
      this.skillsChanged(id, sim);
      this.updates.inventoryChanged(id);
    }
    return out;
  }

  /** 転移の石碑で、触れたことのある別の石碑へ移る。結果を返す（頼んだ人にだけ知らせる） */
  warp(id: string, to: unknown): WarpOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const out = warp(sim, to);
    if (out.ok) {
      this.crafts.cancel(id);
      this.cooks.cancel(id);
    this.brews.cancel(id);
      this.pois.cancel(id);
    }
    return out;
  }

  /** 場所（採取・採掘・釣り・宝箱・女神像）を使う。返事を返す（頼んだ人にだけ知らせる）。倒れている人も、理由つきで断る */
  poiUse(id: string, poi: unknown): PoiReply | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const reply = this.pois.use(id, sim, poi);
    if ("result" in reply && reply.result.ok) {
      this.poiDone(id);
      if (reply.result.kind === "chest") this.updates.placeFound(id);
    }
    return reply;
  }

  /** 採取・採掘・釣りを終える。手に入ったものを持ち物に入れる */
  poiFinish(id: string): PoiResultOutcome | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    const out = this.pois.finish(id, sim);
    if (out.ok) this.poiDone(id);
    return out;
  }

  /** 風の欠片を拾う。拾えたら、持ち物（装備）・場所の記録を送り直す */
  shardPick(id: string, shard: unknown): ShardResultMessage {
    const sim = this.players.get(id);
    if (!sim) return { type: "shardResult", shard: "", ok: false, reason: "unknown" };
    const out = pickShard(sim, shard);
    if (out.ok) this.updates.poiChanged(id);
    return out;
  }

  /** 受付で風の欠片のごほうびをもらう */
  shardClaim(id: string): ShardClaimResultMessage {
    const sim = this.players.get(id);
    if (!sim) return { type: "shardClaimResult", ok: false, reason: "far" };
    const out = claimShardReward(sim);
    if (out.ok) {
      this.poiDone(id);
      this.updates.equipmentChanged(id);
    }
    return out;
  }

  private poiDone(id: string): void {
    this.updates.inventoryChanged(id);
    this.updates.poiChanged(id);
  }

  /** 店で買う・売る。店の近くでだけ（買える品は、その店にあるものだけ） */
  shop(id: string, action: "buy" | "sell", item: unknown, count: unknown): { shop: ShopId | null; out: ShopOutcome } | null {
    const sim = this.players.get(id);
    if (!sim) return null;
    if (sim.hp <= 0) return { shop: null, out: { ok: false, reason: "dead" } };
    const shop = shopAt(sim.move.x, sim.move.z);
    if (!shop) return { shop: null, out: { ok: false, reason: "far" } };
    const out = action === "buy" ? sim.progress.buy(shop, item, count) : sim.progress.sell(item, count);
    if (out.ok) this.updates.inventoryChanged(id);
    return { shop: shop.id, out };
  }

  /** 前回呼んでから場所の記録が変わった人と、その記録（時間は残りの秒数） */
  takePoiUpdates(): Array<[string, PoiStateMessage]> {
    const now = this.now();
    const list: Array<[string, PoiStateMessage]> = [];
    for (const id of this.updates.takePoi()) {
      const sim = this.players.get(id);
      if (!sim) continue;
      const { progress } = sim;
      list.push([id, { type: "poi", opened: progress.openedChests(), cooldowns: progress.cooldownsLeft(now), bless: Math.ceil(sim.blessLeft), shards: progress.collectedShards(), shardRewards: progress.claimedShardRewards(), ring: progress.isRingSolved() }]);
    }
    return list;
  }

  /** 前回呼んでから石碑の記録が変わった人と、知っている石碑・新しく触れた石碑を取り出す */
  takeSteleUpdates(): SteleUpdate[] {
    return this.updates.takeSteles();
  }
}
