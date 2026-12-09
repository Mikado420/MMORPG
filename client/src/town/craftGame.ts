import { audio } from "../audio/audio";
import {
  CRAFT_GAP_SEC,
  CRAFT_READY_SEC,
  CRAFT_RING_SEC,
  CRAFT_RING_TARGET_SEC,
  CRAFT_SCORE_MAX,
  ringScore,
} from "@mmorpg/shared";

/** 目印の円と、いちばん外のリングの半径（px） */
const TARGET_R = 40;
const START_R = 130;

/** リングの半径。出た瞬間は START_R、目印の時刻でちょうど TARGET_R に重なり、そのあとも縮み続ける */
export function ringRadius(sec: number): number {
  return Math.max(0, START_R + (TARGET_R - START_R) * (sec / CRAFT_RING_TARGET_SEC));
}

type Phase = "ready" | "ring" | "gap" | "done";

/**
 * 鍛冶のミニゲーム：縮むリングが目印に重なった瞬間に叩く（PC はクリック・スペース、スマホはタップ）。
 * 叩いた時刻から点数を決める（点数の式は shared の ringScore。server が品質を決める）
 */
export class CraftGame {
  /** 全部叩き終えたとき、リングごとの点数を渡す */
  onDone: (scores: number[]) => void = () => {};
  /** やめたとき */
  onCancel: () => void = () => {};
  private root = document.createElement("div");
  private ring = document.createElement("div");
  private target = document.createElement("div");
  private label = document.createElement("div");
  private info = document.createElement("div");
  private phase: Phase = "done";
  private rings = 0;
  private scores: number[] = [];
  /** 今の段階が始まった時刻（ms） */
  private phaseAt = 0;
  private raf = 0;

  constructor() {
    const r = this.root;
    r.id = "craft-game";
    r.hidden = true;
    this.target.className = "cg-target";
    this.ring.className = "cg-ring";
    this.label.className = "cg-label";
    this.info.className = "cg-info";
    const stage = document.createElement("div");
    stage.className = "cg-stage";
    stage.append(this.target, this.ring);
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "cg-cancel";
    cancel.textContent = "やめる";
    cancel.addEventListener("pointerdown", (e) => e.stopPropagation());
    cancel.addEventListener("click", () => {
      this.stop();
      this.onCancel();
    });
    r.append(this.info, stage, this.label, cancel);
    r.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.hit();
    });
    window.addEventListener("keydown", (e) => {
      if (!this.active || e.code !== "Space" || e.repeat) return;
      e.preventDefault();
      this.hit();
    });
    document.body.appendChild(r);
  }

  get active(): boolean {
    return !this.root.hidden;
  }

  /** rings 回のミニゲームを始める */
  start(rings: number): void {
    this.rings = rings;
    this.scores = [];
    this.root.hidden = false;
    this.ring.style.display = "none";
    this.label.textContent = "";
    this.setPhase("ready");
    this.showInfo();
    this.label.textContent = "リングが目印に重なったら、タップ！";
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.phase = "done";
    this.root.hidden = true;
    cancelAnimationFrame(this.raf);
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    this.phaseAt = performance.now();
  }

  private showInfo(): void {
    this.info.textContent = `${Math.min(this.scores.length + 1, this.rings)} / ${this.rings}`;
  }

  /** リングが出てからの経過（秒） */
  private elapsed(): number {
    return (performance.now() - this.phaseAt) / 1000;
  }

  private hit(): void {
    if (this.phase !== "ring") return;
    this.finishRing(ringScore(this.elapsed()));
  }

  private finishRing(score: number): void {
    this.scores.push(score);
    audio.play(score > 0 ? "craftHit" : "makeNg", { pitch: 0.85 + score / 400 });
    this.ring.style.display = "none";
    this.label.textContent = score >= CRAFT_SCORE_MAX ? "パーフェクト！" : score >= 70 ? "いいぞ！" : score > 0 ? "おしい" : "ミス…";
    this.label.dataset.score = String(score);
    if (this.scores.length >= this.rings) {
      this.phase = "done";
      cancelAnimationFrame(this.raf);
      // 結果が見えるよう、少し待ってから閉じる
      setTimeout(() => {
        if (!this.active) return;
        this.stop();
        this.onDone(this.scores);
      }, CRAFT_GAP_SEC * 1000);
      return;
    }
    this.setPhase("gap");
    this.showInfo();
  }

  private frame = (): void => {
    if (this.phase === "done") return;
    const t = this.elapsed();
    if (this.phase === "ready" && t >= CRAFT_READY_SEC) {
      this.setPhase("ring");
      this.ring.style.display = "";
      this.label.textContent = "";
    } else if (this.phase === "gap" && t >= CRAFT_GAP_SEC) {
      this.setPhase("ring");
      this.ring.style.display = "";
      this.label.textContent = "";
    } else if (this.phase === "ring") {
      if (t >= CRAFT_RING_SEC) this.finishRing(0);
      else {
        const d = ringRadius(t) * 2;
        this.ring.style.width = this.ring.style.height = `${d}px`;
      }
    }
    this.raf = requestAnimationFrame(this.frame);
  };
}
