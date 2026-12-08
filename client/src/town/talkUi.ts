/** NPC に話しかける画面：「話す」ボタン（近くにいるとき）と、会話の言葉の表示 */
export class TalkUi {
  private prompt: HTMLButtonElement;
  private box: HTMLDivElement;
  private nameEl: HTMLDivElement;
  private textEl: HTMLDivElement;
  private nextEl: HTMLDivElement;
  private promptName = "";

  /** 話すボタン・会話の枠を押した（E キーも同じ） */
  onTalk: () => void = () => {};

  constructor() {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    this.prompt = document.createElement("button");
    this.prompt.id = "talk-prompt";
    this.prompt.className = `ui-btn ui-pill${touch ? " touch" : ""}`;
    this.prompt.style.display = "none";
    document.body.appendChild(this.prompt);
    this.box = document.createElement("div");
    this.box.id = "talk-box";
    this.box.className = "ui-panel";
    this.box.style.display = "none";
    this.box.innerHTML = `<div class="talk-name"></div><div class="talk-text"></div><div class="talk-next"></div>`;
    document.body.appendChild(this.box);
    this.nameEl = this.box.querySelector(".talk-name")!;
    this.textEl = this.box.querySelector(".talk-text")!;
    this.nextEl = this.box.querySelector(".talk-next")!;
    for (const el of [this.prompt, this.box]) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onTalk();
      });
    }
    window.addEventListener("keydown", (e) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.code === "KeyE" && !e.repeat) this.onTalk();
    });
    this.touch = touch;
  }

  private touch: boolean;

  /** 近くにいる NPC の名前（いなければ null）。ボタンの表示を切り替える */
  setPrompt(name: string | null): void {
    if (name === null) {
      this.prompt.style.display = "none";
      this.promptName = "";
      return;
    }
    if (name !== this.promptName) {
      this.promptName = name;
      this.prompt.textContent = this.touch ? `話す：${name}` : `[E] 話す：${name}`;
    }
    this.prompt.style.display = "";
  }

  /** 言葉を出す。more は、まだ続きがあるか */
  showLine(name: string, text: string, more: boolean): void {
    this.nameEl.textContent = name;
    this.textEl.textContent = text;
    this.nextEl.textContent = more ? "▼ 続き" : "閉じる";
    this.box.style.display = "";
    this.prompt.style.display = "none";
  }

  hide(): void {
    this.box.style.display = "none";
  }

  get open(): boolean {
    return this.box.style.display !== "none";
  }
}
