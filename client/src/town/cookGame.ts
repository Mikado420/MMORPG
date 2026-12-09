import { audio } from "../audio/audio";
import {
  COOK_CUE_WINDOW_SEC,
  COOK_GAUGE_FALL,
  COOK_GAUGE_RISE,
  COOK_GAUGE_START,
  COOK_GAP_SEC,
  COOK_ZONE_CENTER,
  COOK_ZONE_HALF,
  CRAFT_SCORE_MAX,
  cookCueAt,
  cookCueScore,
} from "@mmorpg/shared";

/**
 * 料理のミニゲーム：「火力」ボタンを長押しして、ゲージを適正の範囲（帯）に保つ。
 * 合図が出たら「食材を入れる」を押す（そのときの火力が点数になる）。
 * PC は Space 長押しで火力、F で食材。点数の式は shared の cookCueScore（品質は server が決める）
 */
export class CookGame {
  /** 全部入れ終えたとき、合図ごとの点数を渡す */
  onDone: (scores: number[]) => void = () => {};
  /** やめたとき */
  onCancel: () => void = () => {};
  private root = document.createElement("div");
  private fill = document.createElement("div");
  private info = document.createElement("div");
  private label = document.createElement("div");
  private fire = document.createElement("button");
  private add = document.createElement("button");
  private cues = 0;
  private scores: number[] = [];
  private startedAt = 0;
  private lastAt = 0;
  private gauge = COOK_GAUGE_START;
  private holding = false;
  private raf = 0;
  private running = false;

  constructor() {
    const r = this.root;
    r.id = "cook-game";
    r.hidden = true;
    this.info.className = "cg-info";
    this.label.className = "cg-label";
    const bar = document.createElement("div");
    bar.className = "ck-bar";
    const zone = document.createElement("div");
    zone.className = "ck-zone";
    zone.style.bottom = `${(COOK_ZONE_CENTER - COOK_ZONE_HALF) * 100}%`;
    zone.style.height = `${COOK_ZONE_HALF * 2 * 100}%`;
    this.fill.className = "ck-fill";
    bar.append(zone, this.fill);
    this.fire.type = "button";
    this.fire.className = "ck-fire";
    this.fire.textContent = "火力アップ\n（長押し）";
    this.add.type = "button";
    this.add.className = "ck-add";
    this.add.textContent = "食材を入れる";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "cg-cancel";
    cancel.textContent = "やめる";
    const row = document.createElement("div");
    row.className = "ck-row";
    row.append(bar, this.fire, this.add);
    r.append(this.info, row, this.label, cancel);
    this.fire.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.holding = true;
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) this.fire.addEventListener(ev, () => (this.holding = false));
    this.add.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.drop();
    });
    cancel.addEventListener("click", () => {
      this.stop();
      this.onCancel();
    });
    r.addEventListener("pointerdown", (e) => e.stopPropagation());
    window.addEventListener("keydown", (e) => {
      if (!this.running || e.repeat) return;
      if (e.code === "Space") {
        e.preventDefault();
        this.holding = true;
      } else if (e.code === "KeyF" || e.code === "Enter") {
        e.preventDefault();
        this.drop();
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space") this.holding = false;
    });
    document.body.appendChild(r);
  }

  get active(): boolean {
    return !this.root.hidden;
  }

  /** cues 回の合図があるミニゲームを始める */
  start(cues: number): void {
    this.cues = cues;
    this.scores = [];
    this.gauge = COOK_GAUGE_START;
    this.holding = false;
    this.startedAt = this.lastAt = performance.now();
    this.running = true;
    this.root.hidden = false;
    this.label.textContent = "火力を帯に合わせて、合図で食材を入れよう";
    this.showInfo();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    this.holding = false;
    this.root.hidden = true;
    cancelAnimationFrame(this.raf);
  }

  private showInfo(): void {
    this.info.textContent = `${Math.min(this.scores.length + 1, this.cues)} / ${this.cues}`;
  }

  /** 今出ている合図の番号（なければ -1）。点数がまだついていない合図のうち、最初のもの */
  private cueNow(t: number): number {
    const i = this.scores.length;
    if (i >= this.cues) return -1;
    const at = cookCueAt(i);
    return t >= at && t < at + COOK_CUE_WINDOW_SEC ? i : -1;
  }

  private drop(): void {
    if (!this.running) return;
    const t = (performance.now() - this.startedAt) / 1000;
    if (this.cueNow(t) < 0) return;
    this.record(cookCueScore(this.gauge));
  }

  private record(score: number): void {
    this.scores.push(score);
    audio.play(score > 0 ? "cookSizzle" : "makeNg", { pitch: 0.9 + score / 500 });
    this.label.textContent = score >= CRAFT_SCORE_MAX ? "ちょうどいい火加減！" : score >= 70 ? "いいぞ！" : score > 0 ? "おしい" : "ミス…";
    if (this.scores.length >= this.cues) {
      this.running = false;
      cancelAnimationFrame(this.raf);
      this.add.classList.remove("cue");
      setTimeout(() => {
        if (!this.active) return;
        this.stop();
        this.onDone(this.scores);
      }, COOK_GAP_SEC * 300);
      return;
    }
    this.showInfo();
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.1, (now - this.lastAt) / 1000);
    this.lastAt = now;
    this.gauge = Math.min(1, Math.max(0, this.gauge + (this.holding ? COOK_GAUGE_RISE : -COOK_GAUGE_FALL) * dt));
    this.fill.style.height = `${this.gauge * 100}%`;
    const t = (now - this.startedAt) / 1000;
    const i = this.scores.length;
    // 合図の時間内に入れなかったら 0 点
    if (i < this.cues && t >= cookCueAt(i) + COOK_CUE_WINDOW_SEC) this.record(0);
    this.add.classList.toggle("cue", this.running && this.cueNow(t) >= 0);
    this.fire.classList.toggle("on", this.holding);
    if (this.running) this.raf = requestAnimationFrame(this.frame);
  };
}
