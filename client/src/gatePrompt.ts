import { audio } from "./audio/audio";
import "./cave.css";

/**
 * 洞窟の入口・出口のそばで出るボタン（PC は F キーでも押せる）。
 * 押したら、結果が届くまで（setBusy(false) まで）は押せない
 */
export class GatePrompt {
  private el: HTMLButtonElement;
  private visible = false;
  private busy = false;
  /** 押された */
  onUse: () => void = () => {};

  /** aboveTalk なら、話しかけの画面に重ならないよう、PC では少し上に出す（船頭の渡し） */
  constructor(pcText: string, touchText: string, aboveTalk = false) {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    this.el = document.createElement("button");
    this.el.className = `ui-btn ui-pill gate-prompt${aboveTalk ? " above-talk" : ""}${touch ? " touch" : ""}`;
    this.el.textContent = touch ? touchText : `[F] ${pcText}`;
    this.el.style.display = "none";
    document.body.appendChild(this.el);
    this.el.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.el.addEventListener("click", () => this.use());
    window.addEventListener("keydown", (e) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.code === "KeyF" && !e.repeat && this.visible) this.use();
    });
  }

  /** 毎フレーム呼ぶ。そばにいるときだけ出す */
  update(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.el.style.display = visible ? "" : "none";
  }

  /** 結果を待っているあいだは押せない */
  setBusy(busy: boolean): void {
    this.busy = busy;
    this.el.disabled = busy;
  }

  private use(): void {
    if (this.busy) return;
    this.setBusy(true);
    audio.play("gate");
    this.onUse();
  }
}
