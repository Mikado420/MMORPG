import { SKILL_DEFS, type SkillId } from "@mmorpg/shared";
import type { InputState } from "./input";

const LABELS: Record<SkillId, string> = { 1: "斬り払い", 2: "踏み込み" };

/**
 * スキルのボタン（PC は画面下に並べ、1・2 キーでも使える。スマホは攻撃ボタンのまわり）。
 * 待ち時間中は、残り時間（秒）を表示する
 */
export class SkillButtons {
  private cells: Record<SkillId, { btn: HTMLElement; cover: HTMLElement; time: HTMLElement; text: string }>;

  constructor(input: InputState) {
    const root = document.createElement("div");
    root.id = "skill-bar";
    if (window.matchMedia("(pointer: coarse)").matches) root.classList.add("touch");
    const make = (id: SkillId) => {
      const btn = document.createElement("button");
      btn.className = `skill-btn skill-${id}`;
      btn.innerHTML = `<span class="skill-key">${id}</span><span class="skill-name">${LABELS[id]}</span><span class="skill-cover"></span><span class="skill-time"></span>`;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        input.queueSkill(id);
      });
      root.appendChild(btn);
      return {
        btn,
        cover: btn.querySelector<HTMLElement>(".skill-cover")!,
        time: btn.querySelector<HTMLElement>(".skill-time")!,
        text: "",
      };
    };
    this.cells = { 1: make(1), 2: make(2) };
    document.body.appendChild(root);
  }

  /** 毎フレーム呼ぶ。待ち時間の残り（秒）と MP を渡す */
  update(slashLeft: number, thrustLeft: number, mp: number): void {
    this.show(1, slashLeft, mp);
    this.show(2, thrustLeft, mp);
  }

  private show(id: SkillId, left: number, mp: number): void {
    const cell = this.cells[id];
    const def = SKILL_DEFS[id];
    const lacking = mp < def.mpCost;
    const text = left > 0 ? left.toFixed(1) : "";
    cell.btn.classList.toggle("lacking", lacking);
    if (text === cell.text && left > 0) {
      cell.cover.style.height = `${(100 * left) / def.cooldown}%`;
      return;
    }
    cell.text = text;
    cell.time.textContent = text;
    cell.cover.style.height = left > 0 ? `${(100 * left) / def.cooldown}%` : "0";
  }
}
