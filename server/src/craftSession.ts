import {
  CRAFT_SESSION_MAX_SEC,
  RECIPE_DEFS,
  isRecipeId,
  minCraftSec,
  validScores,
  type CraftFinishOutcome,
  type CraftStartOutcome,
  type RecipeId,
} from "@mmorpg/shared";
import type { PlayerProgress } from "./playerProgress.js";

interface Session {
  recipe: RecipeId;
  count: number;
  /** 始めた時刻（ミリ秒。server の時計） */
  startedAt: number;
}

/**
 * 鍛冶のミニゲームの進み具合（1人1つまで）。
 * 始めた時刻は server が決めるので、client が時間をごまかして短く見せることはできない。
 * 素材は終わるまで減らない（途中でやめても何も失わない）
 */
export class CraftSessions {
  private sessions = new Map<string, Session>();

  constructor(private now: () => number) {}

  /** 始める。作れないときは理由を返す（前の続きは捨てる） */
  start(id: string, progress: PlayerProgress, near: boolean, recipe: unknown, count: unknown): CraftStartOutcome {
    this.sessions.delete(id);
    if (!near) return { ok: false, reason: "far" };
    const reason = progress.checkCraft(recipe, count);
    if (reason) return { ok: false, reason };
    const r = recipe as RecipeId;
    const n = count as number;
    this.sessions.set(id, { recipe: r, count: n, startedAt: this.now() });
    return { ok: true, recipe: r, count: n, rings: RECIPE_DEFS[r].rings };
  }

  /**
   * 成績を受け取って作る。始めていない・時間が長すぎる・成績の形がおかしい・短すぎる時間のときは、
   * 作らずに理由を返す。成績がおかしいときは始めたことも取り消す
   */
  finish(id: string, progress: PlayerProgress, near: boolean, scores: unknown): CraftFinishOutcome {
    const s = this.sessions.get(id);
    if (!s || !isRecipeId(s.recipe)) return { ok: false, reason: "no_session" };
    this.sessions.delete(id);
    if (!near) return { ok: false, reason: "far" };
    const elapsed = (this.now() - s.startedAt) / 1000;
    if (elapsed > CRAFT_SESSION_MAX_SEC) return { ok: false, reason: "expired" };
    if (!validScores(scores, RECIPE_DEFS[s.recipe].rings)) return { ok: false, reason: "bad_scores" };
    if (elapsed < minCraftSec(scores)) return { ok: false, reason: "too_fast" };
    return progress.finishCraft(s.recipe, s.count, scores);
  }

  cancel(id: string): void {
    this.sessions.delete(id);
  }
}
