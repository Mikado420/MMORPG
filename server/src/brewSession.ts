import {
  BREW_DEFS,
  BREW_SESSION_MAX_SEC,
  isPotionId,
  minBrewSec,
  validScores,
  type BrewFinishOutcome,
  type BrewStartOutcome,
  type PotionId,
} from "@mmorpg/shared";
import type { PlayerProgress } from "./playerProgress.js";

interface Session {
  recipe: PotionId;
  count: number;
  /** 始めた時刻（ミリ秒。server の時計） */
  startedAt: number;
}

/**
 * 調合のミニゲームの進み具合（1人1つまで。鍛冶・料理と同じ決まり）。
 * 始めた時刻は server が決めるので、client が時間をごまかして短く見せることはできない。
 * 素材は終わるまで減らない
 */
export class BrewSessions {
  private sessions = new Map<string, Session>();

  constructor(private now: () => number) {}

  start(id: string, progress: PlayerProgress, near: boolean, recipe: unknown, count: unknown): BrewStartOutcome {
    this.sessions.delete(id);
    if (!near) return { ok: false, reason: "far" };
    const reason = progress.checkBrew(recipe, count);
    if (reason) return { ok: false, reason };
    const r = recipe as PotionId;
    const n = count as number;
    this.sessions.set(id, { recipe: r, count: n, startedAt: this.now() });
    return { ok: true, recipe: r, count: n, stages: BREW_DEFS[r].stages };
  }

  finish(id: string, progress: PlayerProgress, near: boolean, scores: unknown): BrewFinishOutcome {
    const s = this.sessions.get(id);
    if (!s || !isPotionId(s.recipe)) return { ok: false, reason: "no_session" };
    this.sessions.delete(id);
    if (!near) return { ok: false, reason: "far" };
    const elapsed = (this.now() - s.startedAt) / 1000;
    if (elapsed > BREW_SESSION_MAX_SEC) return { ok: false, reason: "expired" };
    const stages = BREW_DEFS[s.recipe].stages;
    if (!validScores(scores, stages)) return { ok: false, reason: "bad_scores" };
    if (elapsed < minBrewSec(stages)) return { ok: false, reason: "too_fast" };
    return progress.finishBrew(s.recipe, s.count, scores);
  }

  cancel(id: string): void {
    this.sessions.delete(id);
  }
}
