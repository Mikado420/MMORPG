import "./cook.css";
import { DISH_DEFS, DISH_NAMES, buffText, type BuffSave, type DishId } from "@mmorpg/shared";

/** 料理の印（絵文字） */
const DISH_ICON: Record<DishId, string> = { meat_skewer: "🍖", fish_soup: "🍲", boar_stew: "🥘", shell_porridge: "🍚", wind_salad: "🥗", frog_fritter: "🍤", apple_tart: "🥧", moss_soup: "🍵", trout_meuniere: "🐟" };

/** 画面の上に出る、効いている料理と残り時間の印。残り時間は server から届いた値から client が数える */
export class BuffBadge {
  private el = document.createElement("div");
  private buff: BuffSave | null = null;
  private since = 0;

  constructor() {
    this.el.id = "buff-badge";
    this.el.className = "ui-chip";
    this.el.hidden = true;
    document.body.append(this.el);
    setInterval(() => this.render(), 500);
  }

  /** server から届いた、効いている料理（なければ null） */
  set(buff: BuffSave | null): void {
    this.buff = buff;
    this.since = performance.now();
    this.render();
  }

  private render(): void {
    const b = this.buff;
    const left = b ? Math.ceil(b.left - (performance.now() - this.since) / 1000) : 0;
    if (!b || left <= 0) {
      this.el.hidden = true;
      return;
    }
    this.el.hidden = false;
    this.el.textContent = `${DISH_ICON[b.dish]} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    this.el.title = `${DISH_NAMES[b.dish]} ★${b.quality}　${buffText(b.dish, b.quality)}（${DISH_DEFS[b.dish].label}）`;
  }
}
