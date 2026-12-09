import { audio } from "./audio/audio";
import "./stele.css";
import { STELES, steleAt, type SteleDef, type SteleId, type WarpResultMessage } from "@mmorpg/shared";

/** 移動できなかった理由の表示 */
const FAIL_TEXT: Record<string, string> = {
  dead: "倒れている間は移動できません。",
  far: "石碑から離れています。",
  unknown: "まだ触れていない石碑です。",
  same: "いまいる石碑です。",
};

/**
 * 転移の石碑の画面：石碑の近くで「転移の石碑」ボタン（PC は F キー）を出し、
 * 押すと、触れたことのある別の石碑の一覧を出す。移動してよいかは server が決める
 */
export class SteleUi {
  private prompt: HTMLButtonElement;
  private box: HTMLDivElement;
  private list: HTMLDivElement;
  private note: HTMLDivElement;
  private touch = window.matchMedia("(pointer: coarse)").matches;
  /** 触れたことのある石碑（つながっていないときは null で、ボタンも出さない） */
  private known: SteleId[] | null = null;
  /** 今そばにいる石碑 */
  private here: SteleDef | null = null;
  private sent = false;

  /** 行き先を選んだ */
  onWarp: (to: SteleId) => void = () => {};

  constructor() {
    this.prompt = document.createElement("button");
    this.prompt.id = "stele-prompt";
    this.prompt.className = `ui-btn ui-pill${this.touch ? " touch" : ""}`;
    this.prompt.textContent = this.touch ? "転移の石碑" : "[F] 転移の石碑";
    this.prompt.style.display = "none";
    document.body.appendChild(this.prompt);
    this.box = document.createElement("div");
    this.box.id = "stele-box";
    this.box.className = "ui-panel";
    this.box.hidden = true;
    this.box.innerHTML = `<div class="stele-title">転移の石碑</div><div class="stele-note"></div><div class="stele-list"></div><button class="stele-close">閉じる</button>`;
    document.body.appendChild(this.box);
    this.list = this.box.querySelector(".stele-list")!;
    this.note = this.box.querySelector(".stele-note")!;
    for (const el of [this.prompt, this.box]) {
      el.addEventListener("pointerdown", (e) => e.stopPropagation());
    }
    this.prompt.addEventListener("click", () => this.toggle());
    this.box.querySelector(".stele-close")!.addEventListener("click", () => this.hide());
    window.addEventListener("keydown", (e) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.code === "KeyF" && !e.repeat && this.here && this.known) this.toggle();
    });
  }

  /** 触れたことのある石碑（server から届く。つながっていないときは null） */
  setKnown(known: SteleId[] | null): void {
    this.known = known;
    if (!this.box.hidden) this.render();
  }

  /** 移動の結果 */
  showResult(r: WarpResultMessage): void {
    this.sent = false;
    if (r.ok) {
      audio.play("warp");
      this.hide();
      return;
    }
    this.note.textContent = FAIL_TEXT[r.reason] ?? "移動できませんでした。";
  }

  /** 毎フレーム呼ぶ（プレイヤーの位置）。石碑から離れたら閉じる */
  update(x: number, z: number): void {
    const here = this.known ? steleAt(x, z) : null;
    if (here !== this.here) {
      this.here = here;
      if (!here) this.hide();
      else if (!this.box.hidden) this.render();
    }
    this.prompt.style.display = here && this.box.hidden ? "" : "none";
  }

  hide(): void {
    this.box.hidden = true;
    this.sent = false;
  }

  private toggle(): void {
    if (!this.box.hidden) {
      this.hide();
      return;
    }
    this.render();
    this.box.hidden = false;
    this.prompt.style.display = "none";
  }

  /** 行き先の一覧を作り直す（いまいる石碑のほかの、触れたことのある石碑） */
  private render(): void {
    const here = this.here;
    const dests = (this.known ?? []).filter((id) => id !== here?.id);
    this.list.replaceChildren(
      ...dests.map((id) => {
        const b = document.createElement("button");
        b.textContent = `${STELES[id].name}へ`;
        b.addEventListener("click", () => {
          if (this.sent) return;
          this.sent = true;
          this.note.textContent = "移動しています…";
          this.onWarp(id);
        });
        return b;
      }),
    );
    this.note.textContent = dests.length
      ? `${here ? STELES[here.id].name : ""}の石碑。触れたことのある石碑へ移動できます。`
      : "ほかに触れた石碑がありません。各地の石碑に触れると、ここから移動できます。";
  }
}
