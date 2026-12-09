import { audio } from "../audio/audio";
import "../craft.css";
import {
  CRAFT_MAX_BATCH,
  EQUIP_DEFS,
  ITEM_NAMES,
  JOB_DEFS,
  RECIPE_DEFS,
  isRecipeForJob,
  craftMaterials,
  expToNext,
  qualityCap,
  type CraftResultMessage,
  type CraftStartedMessage,
  type EquipmentView,
  type InventoryEntry,
  type RecipeId,
} from "@mmorpg/shared";
import { CraftGame } from "./craftGame";

const FAIL_TEXT: Record<string, string> = {
  dead: "倒れているあいだは作れません",
  far: "親方のそばで頼んでください",
  unknown_recipe: "そのレシピは知りません",
  locked: "そのレシピはまだ使えません",
  level: "鍛冶のレベルが足りません",
  bad_count: "作る数が正しくありません",
  no_material: "素材が足りません",
  bag_full: "装備の袋がいっぱいです",
  no_session: "もう一度やり直してください",
  expired: "時間が過ぎました。もう一度やり直してください",
  bad_scores: "成績を受け付けられませんでした",
  too_fast: "成績を受け付けられませんでした",
};

/** 鍛冶屋の親方の「作る」の画面：レシピを選び、数を決めて、ミニゲームで作る */
export class CraftUi {
  /** 作り始めたいとき（server に頼む） */
  onStart: (recipe: RecipeId, count: number) => void = () => {};
  /** ミニゲームが終わったとき、成績を渡す */
  onFinish: (scores: number[]) => void = () => {};
  /** 「強化」の画面へ移りたいとき */
  onSwitch: () => void = () => {};
  private box = document.createElement("div");
  private head = document.createElement("span");
  private rows = document.createElement("div");
  private msg = document.createElement("div");
  private game = new CraftGame();
  private view: EquipmentView | null = null;
  private items: readonly InventoryEntry[] = [];
  private counts = new Map<RecipeId, number>();
  /** server の返事を待っているレシピ（二重に頼まない） */
  private waiting = false;

  constructor() {
    this.box.id = "craft-box";
    this.box.className = "ui-panel";
    this.box.hidden = true;
    const head = document.createElement("div");
    head.className = "craft-head";
    const sw = document.createElement("button");
    sw.type = "button";
    sw.textContent = "強化へ";
    sw.addEventListener("click", () => this.onSwitch());
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "閉じる";
    close.addEventListener("click", () => this.hide());
    head.append(this.head, sw, close);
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
    this.render();
  }

  setItems(items: readonly InventoryEntry[]): void {
    this.items = items;
    this.render();
  }

  /** server から「始められたか」が届いたら呼ぶ */
  showStarted(r: CraftStartedMessage): void {
    if (!r.ok) {
      this.waiting = false;
      this.fail(r.reason);
      this.render();
      return;
    }
    this.msg.textContent = "";
    this.game.start(r.rings);
  }

  /** server から作った結果が届いたら呼ぶ */
  showResult(r: CraftResultMessage): void {
    this.waiting = false;
    audio.play(r.ok ? "makeOk" : "deny");
    if (!r.ok) {
      this.fail(r.reason);
      this.render();
      return;
    }
    const name = RECIPE_DEFS[r.recipe].name;
    const stars = "★".repeat(r.quality);
    let text = `${stars} の${name}を ${r.count} 個作った！（経験値 +${r.exp}）`;
    if (r.capped) text += `\n腕前が足りず、出来は ★${r.raw} から ★${r.quality} になった`;
    if (r.levelUps > 0) text += `\n鍛冶のレベルが ${r.level} に上がった！`;
    this.msg.className = "craft-msg ok";
    this.msg.textContent = text;
    this.render();
  }

  private fail(reason: string): void {
    this.msg.className = "craft-msg err";
    this.msg.textContent = FAIL_TEXT[reason] ?? "作れませんでした";
  }

  private render(): void {
    this.rows.replaceChildren();
    const lv = this.view?.smithing ?? { level: 1, exp: 0 };
    const need = expToNext(lv.level);
    this.head.textContent = `鍛冶　Lv${lv.level}${need > 0 ? `（${lv.exp}/${need}）` : "（最大）"}　品質の上限 ★${qualityCap(lv.level)}`;
    if (!this.view) return;
    // 自分の職業で使える装備のレシピを先に並べる
    const job = this.view.job;
    const ordered = [...this.view.recipes.filter((id) => isRecipeForJob(id, job)), ...this.view.recipes.filter((id) => !isRecipeForJob(id, job))];
    for (const id of ordered) {
      const def = RECIPE_DEFS[id];
      const count = this.counts.get(id) ?? 1;
      const mats = craftMaterials(def, count);
      const enough = mats.every((m) => (this.items.find((i) => i.item === m.item)?.count ?? 0) >= m.count);
      const row = document.createElement("div");
      row.className = "craft-row";
      const info = document.createElement("div");
      const l1 = document.createElement("div");
      const eq = EQUIP_DEFS[def.result];
      const forJob = eq.job && eq.job !== job ? `　${JOB_DEFS[eq.job].name}用` : "";
      l1.textContent = `${def.name}${forJob}（${eq.attack > 0 ? `攻撃 +${eq.attack}` : `防御 +${eq.defense}`}）`;
      const l2 = document.createElement("div");
      l2.className = "craft-sub";
      l2.textContent = mats.map((m) => `${ITEM_NAMES[m.item]} ${this.items.find((i) => i.item === m.item)?.count ?? 0}/${m.count}`).join("　");
      info.append(l1, l2);
      const ctl = document.createElement("div");
      ctl.className = "craft-ctl";
      const minus = this.button("−", () => this.setCount(id, count - 1));
      minus.disabled = count <= 1;
      const n = document.createElement("span");
      n.textContent = `×${count}`;
      const plus = this.button("＋", () => this.setCount(id, count + 1));
      plus.disabled = count >= CRAFT_MAX_BATCH;
      const go = this.button("作る", () => this.start(id, count));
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

  private setCount(id: RecipeId, n: number): void {
    this.counts.set(id, Math.min(CRAFT_MAX_BATCH, Math.max(1, n)));
    this.render();
  }

  private start(id: RecipeId, count: number): void {
    this.waiting = true;
    this.msg.textContent = "";
    this.render();
    this.onStart(id, count);
  }
}
