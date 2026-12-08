import { ITEM_NAMES, PLAYER_NAME_MAX, isUsableItem, sanitizeName, type InventoryEntry, type ItemId } from "@mmorpg/shared";
import { EquipmentList } from "./equipmentList";
import { isTyping } from "./input";
import { isAutoAim, isNightFx, setAutoAim, setNightFx } from "./settings";
import { TransferSection } from "./transferSection";

/**
 * 持ち物の画面（自分の名前と、持ち物の名前と個数）。右上の「持ち物」ボタンか、I キーで開け閉めする。
 * 中身は server から届いた一覧をそのまま見せる。名前はここで変えられる（変えてよいかは server が決める）。
 * 引き継ぎコードもここで発行する
 */
export class InventoryPanel {
  /** 名前を変えたいとき呼ばれる（確かめ済みの名前が渡る） */
  onRename: (name: string) => void = () => {};
  /** 回復薬・解毒薬の「使う」を押したとき呼ばれる */
  onUse: (item: ItemId) => void = () => {};
  /** 装備の部分（着ける・外す） */
  readonly equipment = new EquipmentList();
  /** 引き継ぎコードの部分（発行・再発行） */
  readonly transfer = new TransferSection();
  private panel: HTMLDivElement;
  private list: HTMLUListElement;
  private nameText: HTMLSpanElement;
  private editBtn: HTMLButtonElement;
  private form: HTMLFormElement;
  private input: HTMLInputElement;
  private error: HTMLDivElement;
  private items: readonly InventoryEntry[] = [];
  private gold = 0;
  private goldText: HTMLDivElement;

  constructor() {
    const btn = document.createElement("button");
    btn.id = "bag-btn";
    btn.className = "ui-btn";
    btn.textContent = "持ち物";
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggle();
    });

    this.panel = document.createElement("div");
    this.panel.id = "bag-panel";
    this.panel.className = "ui-panel";
    this.panel.hidden = true;
    this.panel.innerHTML = `
      <div class="bag-name"><span class="bag-name-text"></span><button type="button" class="bag-name-edit">名前を変える</button></div>
      <form class="bag-rename" hidden>
        <input type="text" maxlength="${PLAYER_NAME_MAX}" enterkeyhint="done" autocomplete="off" />
        <div class="bag-rename-buttons"><button type="submit">決定</button><button type="button" class="bag-rename-cancel">やめる</button></div>
        <div class="bag-rename-error"></div>
      </form>
      <div class="bag-equip"></div>
      <div class="bag-title">持ち物</div><div class="bag-gold"></div><ul class="bag-list"></ul>
      <div class="bag-title">設定</div>
      <label class="bag-setting"><input type="checkbox" class="bag-autoaim" /><span>攻撃の自動追従（近くの敵へ自動で向く）</span></label>
      <label class="bag-setting"><input type="checkbox" class="bag-nightfx" /><span>夜の光の演出（重いときは切る）</span></label>
      <div class="bag-transfer-slot"></div>`;
    const q = <T extends Element>(sel: string) => this.panel.querySelector<T>(sel)!;
    this.list = q<HTMLUListElement>(".bag-list");
    this.goldText = q<HTMLDivElement>(".bag-gold");
    this.nameText = q<HTMLSpanElement>(".bag-name-text");
    this.editBtn = q<HTMLButtonElement>(".bag-name-edit");
    this.form = q<HTMLFormElement>(".bag-rename");
    this.input = q<HTMLInputElement>(".bag-rename input");
    this.error = q<HTMLDivElement>(".bag-rename-error");
    q<HTMLDivElement>(".bag-equip").appendChild(this.equipment.el);
    q<HTMLDivElement>(".bag-transfer-slot").replaceWith(this.transfer.el);
    document.body.append(btn, this.panel);
    const autoAim = q<HTMLInputElement>(".bag-autoaim");
    autoAim.checked = isAutoAim();
    autoAim.addEventListener("change", () => setAutoAim(autoAim.checked));
    const nightFx = q<HTMLInputElement>(".bag-nightfx");
    nightFx.checked = isNightFx();
    nightFx.addEventListener("change", () => setNightFx(nightFx.checked));

    this.editBtn.addEventListener("click", () => this.startEdit());
    q<HTMLButtonElement>(".bag-rename-cancel").addEventListener("click", () => this.endEdit());
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit();
    });
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.endEdit();
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyI" && !e.repeat && !isTyping(e)) this.toggle();
    });
    this.setName("", false);
    this.render();
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  /** server から持ち物の一覧とゴールドが届いたら呼ぶ */
  set(items: readonly InventoryEntry[], gold = this.gold): void {
    this.items = items;
    this.gold = gold;
    this.render();
  }

  /** 自分の名前を出す。online でないときは名前を変えられない */
  setName(name: string, online: boolean): void {
    this.nameText.textContent = name || "（オフライン）";
    if (!online) this.endEdit();
    this.editBtn.hidden = !online || !this.form.hidden;
    this.transfer.setOnline(online);
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (this.panel.hidden) {
      this.endEdit();
    } else if (document.pointerLockElement) {
      // ボタンを押せるように、視点の固定を外す
      document.exitPointerLock();
    }
  }

  private startEdit(): void {
    this.form.hidden = false;
    this.editBtn.hidden = true;
    this.error.textContent = "";
    this.input.value = this.nameText.textContent ?? "";
    this.input.focus();
    this.input.select();
  }

  private endEdit(): void {
    if (this.form.hidden) return;
    this.form.hidden = true;
    this.editBtn.hidden = false;
    this.input.blur();
  }

  private submit(): void {
    const name = sanitizeName(this.input.value);
    if (!name) {
      this.error.textContent = `1〜${PLAYER_NAME_MAX}文字で入力してください`;
      return;
    }
    this.onRename(name);
    this.nameText.textContent = name;
    this.endEdit();
  }

  private render(): void {
    this.goldText.textContent = `ゴールド：${this.gold.toLocaleString("ja-JP")} G`;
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
      const right = document.createElement("span");
      right.append(num);
      li.append(name, right);
      if (isUsableItem(item)) {
        const use = document.createElement("button");
        use.type = "button";
        use.className = "bag-use";
        use.textContent = "使う";
        use.addEventListener("click", () => this.onUse(item));
        right.append(use);
      }
      this.list.appendChild(li);
    }
  }
}
