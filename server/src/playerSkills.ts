import {
  attackPowerScale,
  passiveValue,
  copyJobSkills,
  emptyJobSkills,
  JOB_IDS,
  allImplementedSkills,
  raiseSkill,
  setSkillSlot,
  skillPointsSpent,
  skillResetCost,
  slotSkill,
  withPassives,
  type CombatStats,
  type PassiveStat,
  type SlotSkill,
  type SkillOutcome,
} from "@mmorpg/shared";
import { ProgressData } from "./playerProgressData.js";

/**
 * スキルツリーの操作（上げる・枠にセットする・振り直す）。決まりは shared/skillTree.ts、判定と保存は server。
 * 育て方は職業ごとに別で、今の職業のものだけを使う
 */
export class SkillProgress extends ProgressData {
  /** 今の職業の育て方（写し） */
  jobSkills(): ReturnType<typeof copyJobSkills> {
    return copyJobSkills(this.skills[this.job]);
  }

  /** 今の職業のスキルを1つ上げる */
  raiseSkill(id: unknown): SkillOutcome {
    const reason = raiseSkill(this.job, this.level, this.skills[this.job], id);
    if (reason) return { ok: false, action: "up", reason };
    this.dirty = true;
    return { ok: true, action: "up", id: id as string };
  }

  /** slot 番目（0 から）の枠に、覚えたアクティブをセットする（null なら外す） */
  setSkillSlot(slot: unknown, id: unknown): SkillOutcome {
    const reason = setSkillSlot(this.job, this.skills[this.job], slot, id);
    if (reason) return { ok: false, action: "slot", reason };
    this.dirty = true;
    return { ok: true, action: "slot" };
  }

  /** 今の職業のスキルを全部振り直す（お金を払う。神官の近くかは呼ぶ側で確かめる） */
  resetSkills(): SkillOutcome {
    if (skillPointsSpent(this.skills[this.job]) === 0) return { ok: false, action: "reset", reason: "empty" };
    const cost = skillResetCost(this.level);
    if (this.gold < cost) return { ok: false, action: "reset", reason: "gold" };
    this.gold -= cost;
    this.skills[this.job] = emptyJobSkills();
    this.dirty = true;
    return { ok: true, action: "reset", cost };
  }

  /** slot 番目（0 から）の枠のスキルの、使うときの動きとスキルレベル（使えないなら null） */
  slotSkill(slot: number): SlotSkill | null {
    return slotSkill(this.job, this.skills[this.job], slot);
  }

  /** テスト用：すべての職業で、今ある技をスキルレベル1で覚えて枠にセットする（レベルとポイントは見ない） */
  learnLegacySkillsForTest(): void {
    for (const j of JOB_IDS) this.skills[j] = allImplementedSkills(j);
    this.dirty = true;
  }

  /** 通常攻撃の威力の倍率（通常攻撃と同じ名前のスキルで上がる） */
  attackScale(): number {
    return attackPowerScale(this.job, this.skills[this.job]);
  }

  /** 戦っている最中に見るパッシブの効き目（取っていなければ 0） */
  passive(stat: PassiveStat): number {
    return passiveValue(this.job, this.skills[this.job], stat);
  }

  /** パッシブの効果を足した強さ */
  withPassives(stats: CombatStats): CombatStats {
    return withPassives(stats, this.job, this.skills[this.job]);
  }
}
