import {
  allocateStats,
  copyStats,
  emptyStats,
  buffMaxMpMult,
  buffMagicMult,
  jobAttackKind,
  jobMaxMp,
  statPowerMult,
  statPointsSpent,
  statResetCost,
  type StatOutcome,
  type StatSave,
} from "@mmorpg/shared";
import { ProgressData } from "./playerProgressData.js";

/**
 * ステータスの操作（振る・振り直す）。決まりは shared/stats.ts、判定と保存は server。
 * 振り方は職業ごとに別で、今の職業のものだけを使う
 */
export class StatProgress extends ProgressData {
  /** 今の職業の振り方（写し） */
  jobStatPoints(): StatSave {
    return copyStats(this.stats[this.job]);
  }

  /** 今の職業の振り方（戦いの計算で毎回読むので、写さずに渡す。書き換えないこと） */
  statsNow(): Readonly<StatSave> {
    return this.stats[this.job];
  }

  /** 今の職業の MP の最大値（知力で増える） */
  maxMp(): number {
    return Math.round(jobMaxMp(this.job, this.stats[this.job]) * buffMaxMpMult(this.buff));
  }

  /** 攻撃・回復の威力にかける倍率（ステータス。魔法・回復の職業は、効いている料理の分も足される） */
  statPower(magicSword = false): number {
    const mult = statPowerMult(this.job, this.stats[this.job], magicSword);
    return jobAttackKind(this.job) === "magic" ? mult * buffMagicMult(this.buff) : mult;
  }

  /** 今の職業のステータスにポイントを振る（add はステータスごとに足す数） */
  allocStats(add: unknown): StatOutcome {
    const reason = allocateStats(this.level, this.stats[this.job], add);
    if (reason) return { ok: false, action: "alloc", reason };
    this.dirty = true;
    return { ok: true, action: "alloc" };
  }

  /** 今の職業のステータスを全部振り直す（お金を払う。神官の近くかは呼ぶ側で確かめる） */
  resetStats(): StatOutcome {
    if (statPointsSpent(this.stats[this.job]) === 0) return { ok: false, action: "reset", reason: "empty" };
    const cost = statResetCost(this.level);
    if (this.gold < cost) return { ok: false, action: "reset", reason: "gold" };
    this.gold -= cost;
    this.stats[this.job] = emptyStats();
    this.dirty = true;
    return { ok: true, action: "reset", cost };
  }

  /** テスト用：今の職業のステータスを、ポイントを見ずにそのまま決める */
  setStatsForTest(stats: Partial<StatSave>): void {
    this.stats[this.job] = { ...emptyStats(), ...stats };
    this.dirty = true;
  }
}
