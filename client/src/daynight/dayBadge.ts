import { dayPhase, type DayPhase } from "@mmorpg/shared";
import { DAY_BADGE } from "./dayConfig";
import { worldNow } from "./clock";

/** 画面の上の真ん中に出る、今が昼か夜かの小さな印（太陽・月。朝と夕方は色が変わる） */
export class DayBadge {
  private el = document.createElement("div");
  private shown: DayPhase | null = null;

  constructor() {
    this.el.id = "day-badge";
    document.body.append(this.el);
  }

  /** 毎フレーム呼んでよい（変わったときだけ書きかえる） */
  update(): void {
    const phase = dayPhase(worldNow());
    if (phase === this.shown) return;
    this.shown = phase;
    const b = DAY_BADGE[phase];
    this.el.textContent = b.icon;
    this.el.title = b.label;
    this.el.style.background = b.bg;
    this.el.setAttribute("aria-label", b.label);
  }
}
