import {
  COOK_SESSION_MAX_SEC,
  DISH_DEFS,
  isDishId,
  minCookSec,
  validScores,
  type CookFinishOutcome,
  type CookStartOutcome,
  type DishId,
} from "@mmorpg/shared";
import type { PlayerProgress } from "./playerProgress.js";

interface Session {
  recipe: DishId;
  count: number;
  /** 始めた時刻（ミリ秒。server の時計） */
  startedAt: number;
}

/**
 * 料理のミニゲームの進み具合（1人1つまで。鍛冶の CraftSessions と同じ決まり）。
 * 始めた時刻は server が決めるので、client が時間をごまかして短く見せることはできない。
 * 素材は終わるまで減らない
 */
export class CookSessions {
  private sessions = new Map<string, Session>();

  constructor(private now: () => number) {}

  start(id: string, progress: PlayerProgress, near: boolean, recipe: unknown, count: unknown): CookStartOutcome {
    this.sessions.delete(id);
    if (!near) return { ok: false, reason: "far" };
    const reason = progress.checkCook(recipe, count);
    if (reason) return { ok: false, reason };
    const r = recipe as DishId;
    const n = count as number;
    this.sessions.set(id, { recipe: r, count: n, startedAt: this.now() });
    return { ok: true, recipe: r, count: n, cues: DISH_DEFS[r].cues };
  }

  finish(id: string, progress: PlayerProgress, near: boolean, scores: unknown): CookFinishOutcome {
    const s = this.sessions.get(id);
    if (!s || !isDishId(s.recipe)) return { ok: false, reason: "no_session" };
    this.sessions.delete(id);
    if (!near) return { ok: false, reason: "far" };
    const elapsed = (this.now() - s.startedAt) / 1000;
    if (elapsed > COOK_SESSION_MAX_SEC) return { ok: false, reason: "expired" };
    const cues = DISH_DEFS[s.recipe].cues;
    if (!validScores(scores, cues)) return { ok: false, reason: "bad_scores" };
    if (elapsed < minCookSec(cues)) return { ok: false, reason: "too_fast" };
    return progress.finishCook(s.recipe, s.count, scores);
  }

  cancel(id: string): void {
    this.sessions.delete(id);
  }
}
