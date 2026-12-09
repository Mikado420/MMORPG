import { audio } from "../audio/audio";
import {
  EQUIP_MAX_PLUS,
  EQUIP_SLOTS,
  ITEM_NAMES,
  SLOT_NAMES,
  enhanceCost,
  enhanceRate,
  EQUIP_DEFS,
  equipMultiplier,
  isEquipId,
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
  private gold = 0;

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

  setItems(items: readonly InventoryEntry[], gold: number): void {
    this.items = items;
    this.gold = gold;
    this.render();
  }

  /** server から強化の結果が届いたら呼ぶ */
  showResult(r: EnhanceResultMessage): void {
    audio.play(!r.ok ? "deny" : r.success ? "enhanceOk" : "enhanceNg");
    this.msg.className = "enhance-msg " + (r.ok ? (r.success ? "ok" : "ng") : "err");
    if (!r.ok) {
      const why = { no_equip: "装備を着けていません", max: "これ以上は強化できません", no_material: "素材が足りません", no_gold: "お金が足りません", far: "親方のそばで頼んでください" };
      this.msg.textContent = why[r.reason];
    } else if (r.success) {
      this.msg.textContent = `${SLOT_NAMES[r.slot]}の強化に成功！ +${r.plus} になった`;
    } else {
      this.msg.textContent = `強化に失敗…素材とお金を失ったが、装備は無事`;
    }
    if (r.ok) this.flash(r.success ? "enhance-fx-ok" : "enhance-fx-ng");
  }

  /** 成功は光、失敗は煙のような暗がり（CSS のアニメーション） */
  private flash(cls: string): void {
    this.box.classList.remove("enhance-fx-ok", "enhance-fx-ng");
    void this.box.offsetWidth;
    this.box.classList.add(cls);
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
      const have = (item: string) => this.items.find((i) => i.item === item)?.count ?? 0;
      const lacking = cost.materials.some((m) => have(m.item) < m.count) || this.gold < cost.gold;
      const rate = Math.round(enhanceRate(e.plus) * 100);
      // 1段階は元の強さの5%なので、小数1けたで見せる（戦うときの値は四捨五入）
      const base = isEquipId(e.id) ? (slot === "weapon" ? EQUIP_DEFS[e.id].attack : EQUIP_DEFS[e.id].defense) : 0;
      const val = (plus: number) => (base * equipMultiplier(e.quality, plus)).toFixed(1);
      const stat = `${slot === "weapon" ? "攻撃" : "防御"} ${val(e.plus)}→${val(e.plus + 1)}`;
      const mats = cost.materials.map((m) => `${ITEM_NAMES[m.item]}×${m.count}（${have(m.item)}）`).join("　");
      info.innerHTML = "";
      const l1 = document.createElement("div");
      l1.textContent = `${SLOT_NAMES[slot]}：${equipLabel(e)}`;
      const l2 = document.createElement("div");
      l2.className = "enhance-sub";
      l2.textContent = maxed ? "最大まで強化済み" : `+${e.plus + 1} へ　成功率 ${rate}%　${stat}`;
      info.append(l1, l2);
      if (!maxed) {
        const l3 = document.createElement("div");
        l3.className = "enhance-sub";
        l3.textContent = `${mats}　${cost.gold}G（所持 ${this.gold}G）`;
        info.appendChild(l3);
      }
      row.appendChild(info);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "強化";
      b.disabled = maxed || lacking;
      b.addEventListener("click", () => this.onEnhance(slot));
      row.appendChild(b);
      this.rows.appendChild(row);
    }
  }
}
