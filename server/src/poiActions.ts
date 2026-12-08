import {
  BLESS_SEC,
  POI_MIN_TIME_RATIO,
  POI_SERVER_RANGE,
  POI_SESSION_MAX_SEC,
  RING_SEQ_TIMEOUT_SEC,
  ringTouch,
  fishCaught,
  poiById,
  poiRespawnSec,
  poiWorkSec,
  rollFish,
  rollFishWait,
  rollYield,
  jobMaxMp,
  type InventoryEntry,
  type PoiDef,
  type PoiFailReason,
  type RingTouchResult,
} from "@mmorpg/shared";
import type { PlayerSim } from "./playerSim.js";

/** 採取・採掘・釣りを始められたか */
export type PoiStartOutcome =
  | { ok: true; poi: string; kind: "gather" | "mine" | "fish"; sec: number; wait: number }
  | { ok: false; poi: string; reason: PoiFailReason };

/** 場所を使った結果 */
export type PoiResultOutcome =
  | { ok: true; poi: string; kind: PoiDef["kind"]; items: InventoryEntry[]; gold: number; bless?: number; mp?: number; ring?: RingTouchResult }
  | { ok: false; poi: string; reason: PoiFailReason };

/** 場所を使う頼みへの返事（始まった・結果が出た） */
export type PoiReply = { started: PoiStartOutcome } | { result: PoiResultOutcome };

interface Session {
  poi: PoiDef;
  /** 始めた時刻（ミリ秒。server の時計） */
  startedAt: number;
  /** 釣りで合図が出るまでの秒数 */
  wait: number;
}

const fail = (poi: string, reason: PoiFailReason): PoiReply => ({ result: { ok: false, poi, reason } });

/**
 * 採取・採掘・釣り・宝箱・女神像の祈り・精霊の泉。
 * 採取・採掘・釣りの途中（1人1つまで）は server が始めた時刻を覚えるので、client が時間を短く見せても通らない。
 * 復活（待ち時間）・開けた宝箱は人ごとの記録に残る。何が手に入るかは server が決める
 */
export class PoiSessions {
  private sessions = new Map<string, Session>();
  /** 石の環：その人がここまで正しく触れた石柱の番号と、最後に触れた時刻（ミリ秒）。保存はしない */
  private rings = new Map<string, { seq: number[]; at: number }>();

  constructor(
    private now: () => number,
    private rng: () => number,
  ) {}

  /** 場所を使う。宝箱・祈りはすぐ結果を返し、採取・採掘・釣りは始める（前の続きは捨てる） */
  use(id: string, sim: PlayerSim, poiId: unknown): PoiReply {
    this.sessions.delete(id);
    const poi = poiById(poiId);
    if (!poi) return fail(String(poiId).slice(0, 40), "unknown");
    if (sim.hp <= 0) return fail(poi.id, "dead");
    if (!near(sim, poi)) return fail(poi.id, "far");
    const progress = sim.progress;
    // 聖域の祭壇：D4 で大ボスの入口になるまでは、眠っていると知らせるだけ
    if (poi.look === "altar") return fail(poi.id, "sleeping");
    if (poi.look === "pillar") return this.touchPillar(id, sim, poi);
    if (poi.kind === "sight" && poi.look !== "statue" && poi.look !== "spring") return fail(poi.id, "nothing");
    if (poi.kind === "chest") {
      // 地下の小部屋の宝箱は、石の環を解いた人だけが開けられる
      if (poi.lock === "ring" && !progress.isRingSolved()) return fail(poi.id, "locked");
      if (!progress.markChestOpened(poi)) return fail(poi.id, "opened");
      const items = (poi.loot?.items ?? []).map((i) => ({ ...i }));
      for (const i of items) progress.addItem(i.item, i.count);
      progress.addGold(poi.loot?.gold ?? 0);
      // 開けた宝箱は地図にも出る（近づいて見つけていなくても）
      progress.discover([poi.id]);
      return { result: { ok: true, poi: poi.id, kind: "chest", items, gold: poi.loot?.gold ?? 0 } };
    }
    const now = this.now();
    if (progress.cooldownLeft(poi.id, now) > 0) return fail(poi.id, "cooldown");
    if (poi.kind === "sight") {
      progress.setCooldown(poi, now + poiRespawnSec(poi) * 1000);
      if (poi.look === "spring") {
        // 精霊の泉：MP が満タンになる
        const max = jobMaxMp(progress.job);
        const mp = Math.max(0, Math.round(max - sim.move.mp));
        sim.move.mp = max;
        return { result: { ok: true, poi: poi.id, kind: "sight", items: [], gold: 0, mp } };
      }
      sim.blessLeft = BLESS_SEC;
      return { result: { ok: true, poi: poi.id, kind: "sight", items: [], gold: 0, bless: BLESS_SEC } };
    }
    const wait = poi.kind === "fish" ? rollFishWait(this.rng) : 0;
    this.sessions.set(id, { poi, startedAt: now, wait });
    return { started: { ok: true, poi: poi.id, kind: poi.kind as "gather" | "mine" | "fish", sec: poiWorkSec(poi), wait } };
  }

  /** 石の環の石柱に触れる。正しい順なら続き、間違えたら最初から。全部正しく触れたら、地下への階段が開く（保存される） */
  private touchPillar(id: string, sim: PlayerSim, poi: PoiDef): PoiReply {
    const progress = sim.progress;
    const done = (ring: RingTouchResult): PoiReply => ({ result: { ok: true, poi: poi.id, kind: "sight", items: [], gold: 0, ring } });
    if (progress.isRingSolved()) return done({ state: "solved" });
    const now = this.now();
    const prev = this.rings.get(id);
    const seq = prev && now - prev.at <= RING_SEQ_TIMEOUT_SEC * 1000 ? prev.seq : [];
    const out = ringTouch(seq, poi.pillar ?? -1);
    this.rings.set(id, { seq: out.seq, at: now });
    if (out.result.state === "solved") progress.markRingSolved();
    return done(out.result);
  }

  /**
   * 採取・採掘・釣りを終える。始めていない・離れた・時間が短すぎる／長すぎる・釣りの押し方が早すぎる／遅すぎる、
   * のときは何も手に入らない（始めたことは取り消す。待ち時間もつかない）
   */
  finish(id: string, sim: PlayerSim): PoiResultOutcome {
    const s = this.sessions.get(id);
    if (!s) return { ok: false, poi: "", reason: "no_session" };
    this.sessions.delete(id);
    const poi = s.poi;
    if (sim.hp <= 0) return { ok: false, poi: poi.id, reason: "dead" };
    if (!near(sim, poi)) return { ok: false, poi: poi.id, reason: "far" };
    const now = this.now();
    const elapsed = (now - s.startedAt) / 1000;
    if (elapsed > POI_SESSION_MAX_SEC) return { ok: false, poi: poi.id, reason: "expired" };
    let items: InventoryEntry[];
    if (poi.kind === "fish") {
      const reaction = elapsed - s.wait;
      if (reaction < 0) return { ok: false, poi: poi.id, reason: "early" };
      if (!fishCaught(reaction)) return { ok: false, poi: poi.id, reason: "missed" };
      items = [{ item: rollFish(this.rng), count: 1 }];
    } else {
      if (elapsed < poiWorkSec(poi) * POI_MIN_TIME_RATIO) return { ok: false, poi: poi.id, reason: "too_fast" };
      items = rollYield(poi, this.rng);
    }
    for (const i of items) sim.progress.addItem(i.item, i.count);
    sim.progress.setCooldown(poi, now + poiRespawnSec(poi) * 1000);
    return { ok: true, poi: poi.id, kind: poi.kind, items, gold: 0 };
  }

  cancel(id: string): void {
    this.sessions.delete(id);
    this.rings.delete(id);
  }
}

function near(sim: PlayerSim, poi: PoiDef): boolean {
  return Math.hypot(poi.x - sim.move.x, poi.z - sim.move.z) <= POI_SERVER_RANGE;
}
