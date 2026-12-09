import { audio } from "../audio/audio";
import {
  BREW_GAP_SEC,
  BREW_SWEEP_SEC,
  BREW_ZONE_HALF,
  CRAFT_SCORE_MAX,
  brewStageAt,
  brewStopScore,
  type ItemId,
  ITEM_NAMES,
} from "@mmorpg/shared";

/** 位置（0〜1）の色。色の帯と鍋の色に使う */
const hue = (p: number): string => `hsl(${Math.round(p * 300)}, 80%, 55%)`;

/**
 * 調合のミニゲーム：材料を1つ入れるたびに、鍋の色が帯の左から右へ変わっていく。
 * 目標の色（帯の印と右上の見本）になった瞬間に「止める」を押す。PC は Space か Enter でも止められる。
 * 点数の式は shared の brewStopScore（品質は server が決める）
 */
export class BrewGame {
  /** 全部の材料を入れ終えたとき、材料ごとの点数を渡す */
  onDone: (scores: number[]) => void = () => {};
  /** やめたとき */
  onCancel: () => void = () => {};
  private root = document.createElement("div");
  private bar = document.createElement("div");
  private zone = document.createElement("div");
  private cursor = document.createElement("div");
  private pot = document.createElement("div");
  private sample = document.createElement("div");
  private info = document.createElement("div");
  private label = document.createElement("div");
  private stop = document.createElement("button");
  private targets: readonly number[] = [];
  private items: readonly ItemId[] = [];
  private scores: number[] = [];
  private startedAt = 0;
  private raf = 0;
  private running = false;
  /** 材料を入れたと知らせた最後の番号 */
  private announced = -1;

  constructor() {
    const r = this.root;
    r.id = "brew-game";
    r.hidden = true;
    this.info.className = "cg-info";
    this.label.className = "cg-label";
    this.bar.className = "bw-bar";
    this.bar.style.background = `linear-gradient(to right, ${[0, 0.2, 0.4, 0.6, 0.8, 1].map(hue).join(", ")})`;
    this.zone.className = "bw-zone";
    this.zone.style.width = `${BREW_ZONE_HALF * 2 * 100}%`;
    this.cursor.className = "bw-cursor";
    this.bar.append(this.zone, this.cursor);
    this.pot.className = "bw-pot";
    this.sample.className = "bw-sample";
    const pots = document.createElement("div");
    pots.className = "bw-pots";
    const potBox = this.captioned(this.pot, "鍋の色");
    const sampleBox = this.captioned(this.sample, "目標の色");
    pots.append(potBox, sampleBox);
    this.stop.type = "button";
    this.stop.className = "bw-stop";
    this.stop.textContent = "止める";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "cg-cancel";
    cancel.textContent = "やめる";
    r.append(this.info, pots, this.bar, this.stop, this.label, cancel);
    this.stop.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.press();
    });
    cancel.addEventListener("click", () => {
      this.end();
      this.onCancel();
    });
    r.addEventListener("pointerdown", (e) => e.stopPropagation());
    window.addEventListener("keydown", (e) => {
      if (!this.running || e.repeat) return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        this.press();
      }
    });
    document.body.appendChild(r);
  }

  private captioned(el: HTMLElement, text: string): HTMLElement {
    const box = document.createElement("div");
    const cap = document.createElement("div");
    cap.className = "bw-cap";
    cap.textContent = text;
    box.append(el, cap);
    return box;
  }

  get active(): boolean {
    return !this.root.hidden;
  }

  /** 材料 items を順に入れて、targets の色で止めるミニゲームを始める */
  start(targets: readonly number[], items: readonly ItemId[]): void {
    this.targets = targets;
    this.items = items;
    this.scores = [];
    this.announced = -1;
    this.startedAt = performance.now();
    this.running = true;
    this.root.hidden = false;
    this.label.textContent = "材料を入れたら、目標の色で止めよう";
    this.pot.style.background = "#444";
    this.showInfo();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.frame);
  }

  end(): void {
    this.running = false;
    this.root.hidden = true;
    cancelAnimationFrame(this.raf);
  }

  private showInfo(): void {
    this.info.textContent = `${Math.min(this.scores.length + 1, this.targets.length)} / ${this.targets.length}`;
  }

  /** 今の材料の、色の位置（0〜1）。材料を入れる前・色が変わり終えたあとは null */
  private posAt(t: number): number | null {
    const i = this.scores.length;
    if (i >= this.targets.length) return null;
    const p = (t - brewStageAt(i)) / BREW_SWEEP_SEC;
    return p >= 0 && p <= 1 ? p : null;
  }

  private press(): void {
    if (!this.running) return;
    const p = this.posAt((performance.now() - this.startedAt) / 1000);
    if (p === null) return;
    this.record(brewStopScore(p, this.targets[this.scores.length]!));
  }

  private record(score: number): void {
    this.scores.push(score);
    audio.play(score > 0 ? "brewBubble" : "makeNg", { pitch: 0.8 + score / 250 });
    this.label.textContent = score >= CRAFT_SCORE_MAX ? "ぴったりの色！" : score >= 70 ? "いい色だ！" : score > 0 ? "おしい" : "失敗…";
    if (this.scores.length >= this.targets.length) {
      this.running = false;
      cancelAnimationFrame(this.raf);
      setTimeout(() => {
        if (!this.active) return;
        this.end();
        this.onDone(this.scores);
      }, BREW_GAP_SEC * 250);
      return;
    }
    this.showInfo();
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const t = (now - this.startedAt) / 1000;
    const i = this.scores.length;
    // 色が変わり終えるまでに止めなかったら 0 点
    if (i < this.targets.length && t > brewStageAt(i) + BREW_SWEEP_SEC) this.record(0);
    const p = this.posAt(t);
    const cur = this.scores.length < this.targets.length ? this.scores.length : this.targets.length - 1;
    const target = this.targets[cur]!;
    this.zone.style.left = `${(target - BREW_ZONE_HALF) * 100}%`;
    this.sample.style.background = hue(target);
    if (p !== null) {
      this.cursor.style.left = `${p * 100}%`;
      this.pot.style.background = hue(p);
      const n = this.scores.length;
      if (this.announced !== n) {
        this.announced = n;
        this.label.textContent = `${ITEM_NAMES[this.items[n % this.items.length]!]}を入れた！`;
      }
    }
    this.stop.classList.toggle("cue", p !== null);
    if (this.running) this.raf = requestAnimationFrame(this.frame);
  };
}
