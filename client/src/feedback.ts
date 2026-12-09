import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { ITEM_NAMES, expToNext, type WorldStateView } from "@mmorpg/shared";
import { audio } from "./audio/audio";
import type { CombatOverlay } from "./combatOverlay";
import type { Notices } from "./notices";
import { COMBAT_UI, NOTICE_UI } from "./sceneConfig";

/** これまでにためた経験値の合計（レベルが上がったときも、入った量を求められるように） */
function totalExp(level: number, exp: number): number {
  let sum = exp;
  for (let lv = 1; lv < level; lv++) sum += expToNext(lv);
  return sum;
}

/**
 * server から届いた知らせを、画面の表示に変える
 * - プレイヤーが受けたダメージの数字（毒で減ったぶんも）と、回復した数字
 * - 自分がアイテムを拾ったお知らせ
 * - 入った経験値と、レベルアップ（ほかの人のレベルアップも頭の上に出す）
 */
export class Feedback {
  /** 前に届いたレベルと経験値（id ごと） */
  private levels = new Map<string, { level: number; exp: number }>();

  /** footOf はプレイヤーの今見えている足元の位置を返す（いなければ null） */
  constructor(
    private overlay: CombatOverlay,
    private notices: Notices,
    private footOf: (id: string) => Vector3 | null,
  ) {}

  onState(state: WorldStateView, selfId: string): void {
    for (const hit of state.hits) {
      if (!state.players.has(hit.targetId)) continue;
      const pos = this.footOf(hit.targetId);
      if (!pos) continue;
      pos.y += COMBAT_UI.damageNumberHeight;
      // 聖職者の癒しの調べで回復した（緑の数字。まわりの人にも見える）
      if (hit.heal) {
        this.overlay.addFloat(pos, `+${hit.damage}`, "heal");
        audio.play("heal", hit.targetId === selfId ? {} : { at: { x: pos.x, z: pos.z }, others: true });
        continue;
      }
      // 敵の攻撃を避けた（判定は server）
      if (hit.evade) {
        this.overlay.addFloat(pos, "回避", "evade");
        if (hit.targetId === selfId) audio.play("dodge");
        continue;
      }
      // 毒で減ったぶんは紫の数字
      this.overlay.addFloat(pos, String(hit.damage), hit.poison ? "poison" : hit.targetId === selfId ? "taken" : "other");
      if (hit.targetId === selfId) audio.play(hit.poison ? "poison" : "hurt");
      // 水晶スライムに魔法を跳ね返された
      if (hit.reflect && hit.targetId === selfId) this.notices.show("魔法を跳ね返された！ 物理で攻めよう");
    }

    for (const p of state.pickups) {
      if (p.playerId !== selfId) continue;
      this.notices.show(`${ITEM_NAMES[p.item]} ×${p.count} を拾った`, false, true);
      audio.play("material");
    }

    const seen = new Set<string>();
    state.players.forEach((p, id) => {
      seen.add(id);
      const before = this.levels.get(id);
      this.levels.set(id, { level: p.level, exp: p.exp });
      if (!before) return;
      const pos = this.footOf(id);
      if (!pos) return;
      pos.y += NOTICE_UI.floatHeight;
      if (p.level > before.level) {
        this.overlay.addFloat(pos.clone(), "LEVEL UP!", "levelup");
        if (id === selfId) this.notices.show(`レベルアップ！ Lv ${p.level}`, true, true);
        audio.play("levelUp", id === selfId ? {} : { at: { x: pos.x, z: pos.z }, others: true });
      }
      if (id !== selfId) return;
      const gained = totalExp(p.level, p.exp) - totalExp(before.level, before.exp);
      if (gained > 0) this.overlay.addFloat(pos.add(new Vector3(0, -0.5, 0)), `+${gained} EXP`, "exp");
    });
    for (const id of this.levels.keys()) if (!seen.has(id)) this.levels.delete(id);
  }

  clear(): void {
    this.levels.clear();
  }
}
