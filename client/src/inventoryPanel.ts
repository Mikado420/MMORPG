import { ITEM_NAMES, isUsableItem, type InventoryEntry, type ItemId } from "@mmorpg/shared";
import { itemIconHtml, itemText } from "./menu/itemIcons";

/** 持ち物のタブ：アイコン付きの格子。タップで右に説明と「使う」を出す。中身は server から届いた一覧をそのまま見せる */
export class InventoryPanel {
  /** ポーション・アンチドートの「使う」を押したとき呼ばれる */
  onUse: (item: ItemId) => void = () => {};
  private grid = document.createElement("div");
  private detail = document.createElement("div");
  private gold = document.createElement("div");
  private items: readonly InventoryEntry[] = [];
  private goldValue = 0;
  private selected: ItemId | null = null;

  constructor(page: HTMLElement) {
    page.classList.add("bag-page");
    const left = document.createElement("div");
    left.className = "bag-left";
    this.gold.className = "bag-gold";
    this.grid.className = "bag-grid";
    left.append(this.gold, this.grid);
    this.detail.className = "menu-detail";
    page.append(left, this.detail);
    this.render();
  }

  /** server から持ち物の一覧とゴールドが届いたら呼ぶ */
  set(items: readonly InventoryEntry[], gold = this.goldValue): void {
    this.items = items;
    this.goldValue = gold;
    if (this.selected && !items.some((e) => e.item === this.selected)) this.selected = null;
    this.render();
  }

  private render(): void {
    this.gold.textContent = `ゴールド　${this.goldValue.toLocaleString("ja-JP")} G`;
    this.grid.replaceChildren();
    for (const { item, count } of this.items) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "bag-cell";
      cell.classList.toggle("on", item === this.selected);
      cell.innerHTML = `${itemIconHtml(item)}<span class="bag-count">${count}</span>`;
      cell.title = ITEM_NAMES[item];
      cell.addEventListener("click", () => {
        this.selected = item;
        this.render();
      });
      this.grid.appendChild(cell);
    }
    this.renderDetail();
  }

  private renderDetail(): void {
    this.detail.replaceChildren();
    const entry = this.items.find((e) => e.item === this.selected);
    if (!entry) {
      const p = document.createElement("p");
      p.className = "menu-hint";
      p.textContent = this.items.length === 0 ? "なにも持っていません" : "アイテムをタップすると説明が出ます";
      this.detail.appendChild(p);
      return;
    }
    const head = document.createElement("div");
    head.className = "menu-detail-head";
    head.innerHTML = `<span class="menu-detail-icon">${itemIconHtml(entry.item)}</span>`;
    const title = document.createElement("div");
    const name = document.createElement("div");
    name.className = "menu-detail-name";
    name.textContent = ITEM_NAMES[entry.item];
    const sub = document.createElement("div");
    sub.className = "menu-detail-sub";
    sub.textContent = `持っている数　${entry.count}`;
    title.append(name, sub);
    head.appendChild(title);
    const text = document.createElement("p");
    text.textContent = itemText(entry.item);
    this.detail.append(head, text);
    if (isUsableItem(entry.item)) {
      const use = document.createElement("button");
      use.type = "button";
      use.className = "menu-main-btn";
      use.textContent = "使う";
      use.addEventListener("click", () => this.onUse(entry.item));
      this.detail.appendChild(use);
    }
  }
}
