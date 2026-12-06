import { ITEM_NAMES, type InventoryEntry } from "@mmorpg/shared";

/**
 * 持ち物の一覧（名前と個数だけ）。右上の「持ち物」ボタンか、I キーで開け閉めする。
 * 中身は server から届いた一覧をそのまま見せる
 */
export class InventoryPanel {
  private panel: HTMLDivElement;
  private list: HTMLUListElement;
  private items: readonly InventoryEntry[] = [];

  constructor() {
    const btn = document.createElement("button");
    btn.id = "bag-btn";
    btn.textContent = "持ち物";
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggle();
    });

    this.panel = document.createElement("div");
    this.panel.id = "bag-panel";
    this.panel.hidden = true;
    this.panel.innerHTML = `<div class="bag-title">持ち物</div><ul class="bag-list"></ul>`;
    this.list = this.panel.querySelector<HTMLUListElement>(".bag-list")!;
    document.body.append(btn, this.panel);

    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyI" && !e.repeat) this.toggle();
    });
    this.render();
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  /** server から持ち物の一覧が届いたら呼ぶ */
  set(items: readonly InventoryEntry[]): void {
    this.items = items;
    this.render();
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
  }

  private render(): void {
    this.list.replaceChildren();
    if (this.items.length === 0) {
      const li = document.createElement("li");
      li.className = "bag-empty";
      li.textContent = "なにも持っていません";
      this.list.appendChild(li);
      return;
    }
    for (const { item, count } of this.items) {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = ITEM_NAMES[item];
      const num = document.createElement("span");
      num.className = "bag-count";
      num.textContent = `×${count}`;
      li.append(name, num);
      this.list.appendChild(li);
    }
  }
}
