import { audio } from "../audio/audio";
import { isTyping } from "../input";

/** メニューのタブ（並びはこのとおり） */
export const MENU_TABS = [
  { id: "bag", label: "持ち物" },
  { id: "equip", label: "装備" },
  { id: "stat", label: "ステータス" },
  { id: "skill", label: "スキル" },
  { id: "map", label: "地図" },
  { id: "log", label: "記録" },
  { id: "settings", label: "設定" },
] as const;
export type MenuTabId = (typeof MENU_TABS)[number]["id"];

/**
 * 「メニュー」ボタン1つと、タブで分けたメニュー画面。
 * 中身（ページ）は各タブの担当が作って page(id) の中に入れる。I キーで持ち物、K キーでスキルのタブを開く
 */
export class MenuPanel {
  private btn = document.createElement("button");
  private panel = document.createElement("div");
  private tabs = new Map<MenuTabId, HTMLButtonElement>();
  private pages = new Map<MenuTabId, HTMLDivElement>();
  private current: MenuTabId = "bag";
  /** タブが開かれたとき呼ばれる */
  onTab: (id: MenuTabId) => void = () => {};

  constructor() {
    this.btn.id = "menu-btn";
    this.btn.className = "ui-btn";
    this.btn.textContent = "メニュー";
    this.btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggle();
    });
    this.panel.id = "menu";
    this.panel.className = "ui-panel";
    this.panel.hidden = true;
    const bar = document.createElement("div");
    bar.className = "menu-tabs";
    for (const t of MENU_TABS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ui-tab";
      b.textContent = t.label;
      b.addEventListener("click", () => this.select(t.id));
      this.tabs.set(t.id, b);
      bar.appendChild(b);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "menu-close";
    close.textContent = "✕ 閉じる";
    close.addEventListener("click", () => this.close());
    bar.appendChild(close);
    const body = document.createElement("div");
    body.className = "menu-body";
    for (const t of MENU_TABS) {
      const page = document.createElement("div");
      page.className = "menu-page ui-parchment";
      page.hidden = true;
      this.pages.set(t.id, page);
      body.appendChild(page);
    }
    this.panel.append(bar, body);
    document.body.append(this.btn, this.panel);
    window.addEventListener("keydown", (e) => {
      if (e.repeat || isTyping(e)) return;
      if (e.code === "KeyI") this.toggleTab("bag");
      else if (e.code === "KeyK") this.toggleTab("skill");
      else if (e.code === "Escape" && this.open) this.close();
    });
    this.select("bag", false);
  }

  /** そのタブの中身を入れる場所 */
  page(id: MenuTabId): HTMLDivElement {
    return this.pages.get(id)!;
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  get tab(): MenuTabId {
    return this.current;
  }

  /** 使えるスキル・ステータスのポイントがあるとき、ボタンに印を付ける */
  setBadge(on: boolean): void {
    this.btn.classList.toggle("has-points", on);
  }

  toggle(): void {
    if (this.open) this.close();
    else this.show(this.current);
  }

  show(id: MenuTabId): void {
    if (!this.open) audio.play("menuOpen");
    this.panel.hidden = false;
    // ボタンを押せるように、視点の固定を外す
    if (document.pointerLockElement) document.exitPointerLock();
    this.select(id);
  }

  close(): void {
    if (this.open) audio.play("menuClose");
    this.panel.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
  }

  private toggleTab(id: MenuTabId): void {
    if (this.open && this.current === id) this.close();
    else this.show(id);
  }

  private select(id: MenuTabId, notify = true): void {
    if (notify && id !== this.current) audio.play("tab");
    this.current = id;
    for (const [k, b] of this.tabs) b.classList.toggle("on", k === id);
    for (const [k, p] of this.pages) p.hidden = k !== id;
    if (notify) this.onTab(id);
  }
}
