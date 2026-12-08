import {
  EQUIP_MAX_PLUS,
  EQUIP_SLOTS,
  ITEM_NAMES,
  SLOT_NAMES,
  enhanceCost,
  enhanceRate,
  equipLabel,
  type EnhanceResultMessage,
  type EquipmentView,
  type EquipSlot,
  type InventoryEntry,
} from "@mmorpg/shared";

/** 鍛冶屋の親方の「強化」の画面。着けている装備ごとに、必要な素材・成功率・強化ボタンを出す */
export class EnhanceUi {
  /** 強化したいとき呼ばれる（server が決める） */
  onEnhance: (slot: EquipSlot) => void = () => {};
  /** 「作る」の画面へ移りたいとき */
  onSwitch: () => void = () => {};
  private box = document.createElement("div");
  private rows = document.createElement("div");
  private msg = document.createElement("div");
  private view: EquipmentView | null = null;
  private items: readonly InventoryEntry[] = [];

  constructor() {
    this.box.id = "enhance-box";
    this.box.className = "ui-panel";
    this.box.hidden = true;
    const head = document.createElement("div");
    head.className = "enhance-head";
    head.innerHTML = `<span>装備の強化</span>`;
    const sw = document.createElement("button");
    sw.type = "button";
    sw.textContent = "作るへ";
    sw.addEventListener("click", () => this.onSwitch());
    head.appendChild(sw);
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "閉じる";
    close.addEventListener("click", () => this.hide());
    head.appendChild(close);
    this.msg.className = "enhance-msg";
    this.box.append(head, this.rows, this.msg);
    document.body.appendChild(this.box);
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
  }

  setEquipment(view: EquipmentView): void {
    this.view = view;
    this.render();
  }

  setItems(items: readonly InventoryEntry[]): void {
    this.items = items;
    this.render();
  }

  /** server から強化の結果が届いたら呼ぶ */
  showResult(r: EnhanceResultMessage): void {
    this.msg.className = "enhance-msg " + (r.ok ? (r.success ? "ok" : "ng") : "err");
    if (!r.ok) {
      const why = { no_equip: "装備を着けていません", max: "これ以上は強化できません", no_material: "素材が足りません", far: "親方のそばで頼んでください" };
      this.msg.textContent = why[r.reason];
    } else if (r.success) {
      this.msg.textContent = `${SLOT_NAMES[r.slot]}の強化に成功！ +${r.plus} になった`;
    } else {
      this.msg.textContent = `強化に失敗…素材を失ったが、装備は無事（次は成功しやすくなる）`;
    }
  }

  private render(): void {
    this.rows.replaceChildren();
    if (!this.view) return;
    for (const slot of EQUIP_SLOTS) {
      const e = this.view.equipment[slot];
      const row = document.createElement("div");
      row.className = "enhance-row";
      const info = document.createElement("div");
      if (!e) {
        info.textContent = `${SLOT_NAMES[slot]}：なし`;
        row.appendChild(info);
        this.rows.appendChild(row);
        continue;
      }
      const maxed = e.plus >= EQUIP_MAX_PLUS;
      const cost = enhanceCost(slot, e.plus);
      const have = this.items.find((i) => i.item === cost.item)?.count ?? 0;
      const rate = Math.round(enhanceRate(e.plus, this.view.enhanceFails) * 100);
      info.innerHTML = "";
      const l1 = document.createElement("div");
      l1.textContent = `${SLOT_NAMES[slot]}：${equipLabel(e)}`;
      const l2 = document.createElement("div");
      l2.className = "enhance-sub";
      l2.textContent = maxed ? "最大まで強化済み" : `+${e.plus + 1} へ　${ITEM_NAMES[cost.item]} ×${cost.count}（持っている ${have}）　成功率 ${rate}%`;
      info.append(l1, l2);
      row.appendChild(info);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "強化";
      b.disabled = maxed || have < cost.count;
      b.addEventListener("click", () => this.onEnhance(slot));
      row.appendChild(b);
      this.rows.appendChild(row);
    }
  }
}
