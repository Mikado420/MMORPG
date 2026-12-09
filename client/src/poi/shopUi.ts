import "./poi.css";
import {
  ITEM_NAMES,
  isRecipeBookId,
  SELL_PRICES,
  SHOPS,
  SHOP_RANGE,
  shopSpot,
  type InventoryEntry,
  type ItemId,
  type ShopFailReason,
  type ShopId,
  type ShopResultMessage,
} from "@mmorpg/shared";

const FAIL_TEXT: Record<ShopFailReason, string> = {
  dead: "倒れている間は売り買いできません。",
  far: "店から離れています。",
  unknown_item: "そのアイテムは扱えません。",
  bad_count: "個数がおかしいようです。",
  not_sold: "この店では売っていません。",
  no_gold: "ゴールドが足りません。",
  no_item: "持っている数が足りません。",
  full: "それ以上は持てません。",
  known: "そのレシピはもう覚えています。",
};

/** 店の画面：買う（ポーション）と、売る（持っている素材）。値段・売り買いしてよいかは server が決める */
export class ShopUi {
  /** 買う・売るボタンを押した */
  onBuy: (item: ItemId, count: number) => void = () => {};
  onSell: (item: ItemId, count: number) => void = () => {};
  private box: HTMLDivElement;
  private title: HTMLDivElement;
  private goldEl: HTMLDivElement;
  private note: HTMLDivElement;
  private buyList: HTMLDivElement;
  private sellList: HTMLDivElement;
  private shop: ShopId | null = null;
  private items: readonly InventoryEntry[] = [];
  private gold = 0;

  constructor() {
    this.box = document.createElement("div");
    this.box.id = "shop-box";
    this.box.className = "ui-panel";
    this.box.hidden = true;
    this.box.innerHTML = `<div class="shop-head"><span class="shop-title"></span><span class="shop-gold"></span></div>
      <div class="shop-note"></div>
      <div class="shop-cols"><div><div class="shop-sub">買う</div><div class="shop-buy"></div></div>
      <div><div class="shop-sub">売る</div><div class="shop-sell"></div></div></div>
      <button class="shop-close" type="button">閉じる</button>`;
    document.body.appendChild(this.box);
    const q = <T extends Element>(sel: string) => this.box.querySelector<T>(sel)!;
    this.title = q<HTMLDivElement>(".shop-title");
    this.goldEl = q<HTMLDivElement>(".shop-gold");
    this.note = q<HTMLDivElement>(".shop-note");
    this.buyList = q<HTMLDivElement>(".shop-buy");
    this.sellList = q<HTMLDivElement>(".shop-sell");
    this.box.addEventListener("pointerdown", (e) => e.stopPropagation());
    q<HTMLButtonElement>(".shop-close").addEventListener("click", () => this.close());
  }

  get isOpen(): boolean {
    return !this.box.hidden;
  }

  open(shop: ShopId): void {
    this.shop = shop;
    this.note.textContent = "";
    this.box.hidden = false;
    this.render();
  }

  close(): void {
    this.box.hidden = true;
    this.shop = null;
  }

  /** 持ち物とゴールドが変わったら呼ぶ */
  setInventory(items: readonly InventoryEntry[], gold: number): void {
    this.items = items;
    this.gold = gold;
    if (this.isOpen) this.render();
  }

  /** 売り買いの結果 */
  showResult(r: ShopResultMessage): void {
    if (!r.ok) {
      this.note.textContent = FAIL_TEXT[r.reason];
      return;
    }
    if (isRecipeBookId(r.item)) {
      this.note.textContent = `${ITEM_NAMES[r.item]} を買って、レシピを覚えた。`;
      return;
    }
    const verb = r.action === "buy" ? "買った" : "売った";
    this.note.textContent = `${ITEM_NAMES[r.item]} ×${r.count} を${verb}。`;
  }

  /** 毎フレーム呼ぶ（プレイヤーの位置）。店から離れたら閉じる */
  update(x: number, z: number): void {
    if (!this.shop) return;
    const spot = shopSpot(this.shop);
    if (Math.hypot(spot.x - x, spot.z - z) > SHOP_RANGE + 2) this.close();
  }

  private button(text: string, enabled: boolean, onClick: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.disabled = !enabled;
    b.addEventListener("click", onClick);
    return b;
  }

  private row(label: string, ...buttons: HTMLButtonElement[]): HTMLDivElement {
    const row = document.createElement("div");
    row.className = "shop-row";
    const name = document.createElement("span");
    name.textContent = label;
    row.append(name, ...buttons);
    return row;
  }

  private render(): void {
    if (!this.shop) return;
    const def = SHOPS[this.shop];
    this.title.textContent = def.name;
    this.goldEl.textContent = `${this.gold.toLocaleString("ja-JP")} G`;
    this.buyList.replaceChildren(
      ...def.stock.map((s) =>
        isRecipeBookId(s.item)
          ? this.row(`${ITEM_NAMES[s.item]} ${s.price}G`, this.button("買う", this.gold >= s.price, () => this.onBuy(s.item, 1)))
          : this.row(`${ITEM_NAMES[s.item]} ${s.price}G`, this.button("1個", this.gold >= s.price, () => this.onBuy(s.item, 1)), this.button("5個", this.gold >= s.price * 5, () => this.onBuy(s.item, 5))),
      ),
    );
    const sellable = this.items.filter((e) => e.count > 0);
    this.sellList.replaceChildren(
      ...(sellable.length
        ? sellable.map((e) =>
            this.row(`${ITEM_NAMES[e.item]} ×${e.count}（${SELL_PRICES[e.item]}G）`, this.button("1個", true, () => this.onSell(e.item, 1)), this.button("全部", true, () => this.onSell(e.item, Math.min(e.count, 99)))),
          )
        : [this.row("売れるものがありません")]),
    );
  }
}
