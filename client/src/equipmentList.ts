import {
  EQUIP_SLOTS,
  SLOT_NAMES,
  JOB_DEFS,
  canEquip,
  equipLabel,
  jobStats,
  totalEquipBonus,
  withEquipBonus,
  type EquipmentView,
  type EquipSlot,
} from "@mmorpg/shared";

/** 持ち物の画面に入れる、装備の部分（着けている装備と、外した装備の袋。着ける・外すボタン付き） */
export class EquipmentList {
  readonly el = document.createElement("div");
  /** 袋の index 番目を着けたい・枠の装備を外したいとき呼ばれる */
  onEquip: (index: number) => void = () => {};
  onUnequip: (slot: EquipSlot) => void = () => {};

  private view: EquipmentView | null = null;
  private level = 1;

  /** 今の職業のレベル（戦うと変わるので、状態のメッセージの値を渡す）。変わったら、強さの表示を直す */
  setLevel(level: number): void {
    if (level === this.level) return;
    this.level = level;
    this.set(this.view);
  }

  constructor() {
    this.el.className = "equip-list";
    this.set(null);
  }

  /** server から装備が届いたら呼ぶ（null ならオフライン＝最初の装備のまま） */
  set(view: EquipmentView | null): void {
    this.view = view;
    this.el.replaceChildren();
    if (!view) {
      const hint = document.createElement("p");
      hint.className = "menu-hint";
      hint.textContent = "サーバーにつながると、装備を確かめて付け替えられます";
      this.el.appendChild(hint);
      return;
    }
    const title = document.createElement("div");
    title.className = "menu-sec-title";
    title.textContent = "装備";
    this.el.appendChild(title);

    const stats = withEquipBonus(jobStats(view.job, this.level), totalEquipBonus(view.equipment));
    const sum = document.createElement("div");
    sum.className = "equip-stats";
    sum.textContent = `${JOB_DEFS[view.job].name} Lv ${this.level}　最大HP ${stats.maxHp}　攻撃 ${stats.attack}　防御 ${stats.defense}`;
    this.el.appendChild(sum);

    for (const slot of EQUIP_SLOTS) {
      const e = view.equipment[slot];
      this.el.appendChild(this.row(`${SLOT_NAMES[slot]}：${e ? equipLabel(e) : "なし"}`, e ? "外す" : null, () => this.onUnequip(slot)));
    }
    if (view.gear.length === 0) return;
    const bag = document.createElement("div");
    bag.className = "menu-sec-title";
    bag.textContent = "装備の袋";
    this.el.appendChild(bag);
    view.gear.forEach((g, i) => {
      const ok = EQUIP_SLOTS.some((s) => canEquip(view.job, s, g));
      this.el.appendChild(this.row(equipLabel(g), ok ? "着ける" : null, () => this.onEquip(i)));
    });
  }

  private row(text: string, button: string | null, onClick: () => void): HTMLElement {
    const li = document.createElement("div");
    li.className = "equip-row";
    const span = document.createElement("span");
    span.textContent = text;
    li.appendChild(span);
    if (button) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = button;
      b.addEventListener("click", onClick);
      li.appendChild(b);
    }
    return li;
  }
}
