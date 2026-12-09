import { audio } from "../audio/audio";
import "../craft.css";
import "../brew.css";
import {
  BREW_MAX_BATCH_LIMIT,
  BREW_DEFS,
  ITEM_NAMES,
  potionText,
  POTION_NAMES,
  potionItemName,
  brewMaterials,
  expToNext,
  qualityCap,
  type BrewResultMessage,
  type BrewStartedMessage,
  type PotionId,
  type EquipmentView,
  type InventoryEntry,
} from "@mmorpg/shared";
import { BrewGame } from "./brewGame";

const FAIL_TEXT: Record<string, string> = {
  dead: "倒れているあいだは作れません",
  far: "調合師のそばで頼んでください",
  unknown_recipe: "そのレシピは知りません",
  locked: "そのレシピはまだ使えません",
  level: "調合のレベルが足りません",
  bad_count: "作る数が正しくありません",
  no_material: "素材が足りません",
  bag_full: "持ち物がいっぱいです",
  no_session: "もう一度やり直してください",
  expired: "時間が過ぎました。もう一度やり直してください",
  bad_scores: "成績を受け付けられませんでした",
  too_fast: "成績を受け付けられませんでした",
};

/** 調合室の調合師の「作る」の画面：レシピを選び、数を決めて、色合わせのミニゲームで作る */
export class BrewUi {
  onStart: (recipe: PotionId, count: number) => void = () => {};
  onFinish: (scores: number[]) => void = () => {};
  private box = document.createElement("div");
  private head = document.createElement("span");
  private rows = document.createElement("div");
  private msg = document.createElement("div");
  private game = new BrewGame();
  private view: EquipmentView | null = null;
  private items: readonly InventoryEntry[] = [];
  private counts = new Map<PotionId, number>();
  private waiting = false;

  constructor() {
    this.box.id = "brew-box";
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
    this.game.end();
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

  showStarted(r: BrewStartedMessage): void {
    if (!r.ok) {
      this.waiting = false;
      this.fail(r.reason);
      this.render();
      return;
    }
    this.msg.textContent = "";
    const def = BREW_DEFS[r.recipe];
    // 材料を入れる順（材料の個数ぶん、材料の順に回す）
    const order = def.materials.flatMap((m) => Array.from({ length: m.count }, () => m.item));
    this.game.start(def.targets, order);
  }

  showResult(r: BrewResultMessage): void {
    this.waiting = false;
    audio.play(r.ok ? "makeOk" : "deny");
    if (!r.ok) {
      this.fail(r.reason);
      this.render();
      return;
    }
    let text = `${potionItemName(r.recipe, r.quality)} を ${r.count} 個作った！（経験値 +${r.exp}）\n持ち物から使えます`;
    if (r.capped) text += `\n腕前が足りず、出来は ★${r.raw} から ★${r.quality} になった`;
    if (r.levelUps > 0) text += `\n調合のレベルが ${r.level} に上がった！`;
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
    const lv = this.view?.brewing ?? { level: 1, exp: 0 };
    const need = expToNext(lv.level);
    this.head.textContent = `調合　Lv${lv.level}${need > 0 ? `（${lv.exp}/${need}）` : "（最大）"}　品質の上限 ★${qualityCap(lv.level)}`;
    if (!this.view) return;
    for (const id of this.view.potions) {
      const def = BREW_DEFS[id];
      const count = this.counts.get(id) ?? 1;
      const mats = brewMaterials(def, count);
      const enough = mats.every((m) => this.have(m.item) >= m.count);
      const row = document.createElement("div");
      row.className = "craft-row";
      const info = document.createElement("div");
      const l1 = document.createElement("div");
      l1.textContent = `${POTION_NAMES[id]}（${potionText(id, 1)}〜）`;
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
      plus.disabled = count >= BREW_MAX_BATCH_LIMIT;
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

  private setCount(id: PotionId, n: number): void {
    this.counts.set(id, Math.min(BREW_MAX_BATCH_LIMIT, Math.max(1, n)));
    this.render();
  }

  private start(id: PotionId, count: number): void {
    this.waiting = true;
    this.msg.textContent = "";
    this.render();
    this.onStart(id, count);
  }
}
