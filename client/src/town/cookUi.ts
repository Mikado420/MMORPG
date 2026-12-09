import { audio } from "../audio/audio";
import "../craft.css";
import "../cook.css";
import {
  COOK_MAX_BATCH_LIMIT,
  DISH_DEFS,
  ITEM_NAMES,
  buffText,
  cookMaterials,
  expToNext,
  qualityCap,
  type CookResultMessage,
  type CookStartedMessage,
  type DishId,
  type EquipmentView,
  type InventoryEntry,
} from "@mmorpg/shared";
import { CookGame } from "./cookGame";

const FAIL_TEXT: Record<string, string> = {
  dead: "倒れているあいだは作れません",
  far: "料理人のそばで頼んでください",
  unknown_recipe: "そのレシピは知りません",
  locked: "そのレシピはまだ使えません",
  level: "料理のレベルが足りません",
  bad_count: "作る数が正しくありません",
  no_material: "素材が足りません",
  bag_full: "持ち物がいっぱいです",
  no_session: "もう一度やり直してください",
  expired: "時間が過ぎました。もう一度やり直してください",
  bad_scores: "成績を受け付けられませんでした",
  too_fast: "成績を受け付けられませんでした",
};

/** 調理場の料理人の「作る」の画面：レシピを選び、数を決めて、火加減のミニゲームで作る */
export class CookUi {
  onStart: (recipe: DishId, count: number) => void = () => {};
  onFinish: (scores: number[]) => void = () => {};
  private box = document.createElement("div");
  private head = document.createElement("span");
  private rows = document.createElement("div");
  private msg = document.createElement("div");
  private game = new CookGame();
  private view: EquipmentView | null = null;
  private items: readonly InventoryEntry[] = [];
  private counts = new Map<DishId, number>();
  private waiting = false;

  constructor() {
    this.box.id = "cook-box";
    this.box.className = "ui-panel";
    this.box.hidden = true;
    const head = document.createElement("div");
    head.className = "craft-head";
    const close = this.button("閉じる", () => this.hide());
    head.append(this.head, close);
    this.msg.className = "craft-msg";
    this.box.append(head, this.rows, this.msg);
    document.body.appendChild(this.box);
    this.game.onDone = (scores) => this.onFinish(scores);
    this.game.onCancel = () => {
      this.waiting = false;
      this.msg.className = "craft-msg";
      this.msg.textContent = "やめました（素材は減っていません）";
      this.render();
    };
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  show(): void {
    this.box.hidden = false;
    this.msg.textContent = "";
    this.render();
  }

  hide(): void {
    this.box.hidden = true;
    this.game.stop();
    this.waiting = false;
  }

  setEquipment(view: EquipmentView): void {
    this.view = view;
    if (this.open) this.render();
  }

  setItems(items: readonly InventoryEntry[]): void {
    this.items = items;
    if (this.open) this.render();
  }

  showStarted(r: CookStartedMessage): void {
    if (!r.ok) {
      this.waiting = false;
      this.fail(r.reason);
      this.render();
      return;
    }
    this.msg.textContent = "";
    this.game.start(r.cues);
  }

  showResult(r: CookResultMessage): void {
    this.waiting = false;
    audio.play(r.ok ? "makeOk" : "deny");
    if (!r.ok) {
      this.fail(r.reason);
      this.render();
      return;
    }
    let text = `★${r.quality} の${DISH_DEFS[r.recipe].name}を ${r.count} 個作った！（経験値 +${r.exp}）\n持ち物から食べると、少しのあいだ強くなります`;
    if (r.capped) text += `\n腕前が足りず、出来は ★${r.raw} から ★${r.quality} になった`;
    if (r.levelUps > 0) text += `\n料理のレベルが ${r.level} に上がった！`;
    this.msg.className = "craft-msg ok";
    this.msg.textContent = text;
    this.render();
  }

  private fail(reason: string): void {
    this.msg.className = "craft-msg err";
    this.msg.textContent = FAIL_TEXT[reason] ?? "作れませんでした";
  }

  private have(item: string): number {
    return this.items.find((i) => i.item === item)?.count ?? 0;
  }

  private render(): void {
    this.rows.replaceChildren();
    const lv = this.view?.cooking ?? { level: 1, exp: 0 };
    const need = expToNext(lv.level);
    this.head.textContent = `料理　Lv${lv.level}${need > 0 ? `（${lv.exp}/${need}）` : "（最大）"}　品質の上限 ★${qualityCap(lv.level)}`;
    if (!this.view) return;
    for (const id of this.view.dishes) {
      const def = DISH_DEFS[id];
      const count = this.counts.get(id) ?? 1;
      const mats = cookMaterials(def, count);
      const enough = mats.every((m) => this.have(m.item) >= m.count);
      const row = document.createElement("div");
      row.className = "craft-row";
      const info = document.createElement("div");
      const l1 = document.createElement("div");
      l1.textContent = `${def.name}（${buffText(id, 1)}〜）`;
      const l2 = document.createElement("div");
      l2.className = "craft-sub";
      l2.textContent = mats.map((m) => `${ITEM_NAMES[m.item]} ${this.have(m.item)}/${m.count}`).join("　");
      info.append(l1, l2);
      const ctl = document.createElement("div");
      ctl.className = "craft-ctl";
      const minus = this.button("−", () => this.setCount(id, count - 1));
      minus.disabled = count <= 1;
      const n = document.createElement("span");
      n.textContent = `×${count}`;
      const plus = this.button("＋", () => this.setCount(id, count + 1));
      plus.disabled = count >= COOK_MAX_BATCH_LIMIT;
      const go = this.button(lv.level < def.minLevel ? `Lv${def.minLevel}で解放` : "作る", () => this.start(id, count));
      go.disabled = !enough || this.waiting || this.game.active || lv.level < def.minLevel;
      ctl.append(minus, n, plus, go);
      row.append(info, ctl);
      this.rows.appendChild(row);
    }
  }

  private button(text: string, on: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", on);
    return b;
  }

  private setCount(id: DishId, n: number): void {
    this.counts.set(id, Math.min(COOK_MAX_BATCH_LIMIT, Math.max(1, n)));
    this.render();
  }

  private start(id: DishId, count: number): void {
    this.waiting = true;
    this.msg.textContent = "";
    this.render();
    this.onStart(id, count);
  }
}
