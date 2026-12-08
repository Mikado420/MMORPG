import { SKILL_SLOT_COUNT, skillInfo, skillNode, slotSkill, type JobId, type JobSkillSave, type SkillId } from "@mmorpg/shared";
import type { InputState } from "./input";

interface Cell {
  btn: HTMLElement;
  name: HTMLElement;
  cover: HTMLElement;
  time: HTMLElement;
  text: string;
}

/**
 * スキルの枠4つのボタン（PC は画面の右下に並べ、1〜4 キーでも使える。スマホは攻撃ボタンのまわり）。
 * 枠に入れたスキルの名前を出し、待ち時間中は残り時間（秒）を表示する。空いた枠は「空き」
 */
export class SkillButtons {
  private cells: Cell[] = [];
  private shown = "";
  /** 枠ごとの、使うときの動き（空きは null） */
  private impls: (SkillId | null)[] = [];
  private job: JobId = "swordsman";

  constructor(input: InputState) {
    const root = document.createElement("div");
    root.id = "skill-bar";
    if (window.matchMedia("(pointer: coarse)").matches) root.classList.add("touch");
    for (let i = 0; i < SKILL_SLOT_COUNT; i++) {
      const btn = document.createElement("button");
      btn.className = `skill-btn skill-${i + 1}`;
      btn.innerHTML = `<span class="skill-key">${i + 1}</span><span class="skill-name"></span><span class="skill-cover"></span><span class="skill-time"></span>`;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        input.queueSkill(i + 1);
      });
      root.appendChild(btn);
      this.cells.push({
        btn,
        name: btn.querySelector<HTMLElement>(".skill-name")!,
        cover: btn.querySelector<HTMLElement>(".skill-cover")!,
        time: btn.querySelector<HTMLElement>(".skill-time")!,
        text: "",
      });
    }
    document.body.appendChild(root);
  }

  /** 毎フレーム呼ぶ。職業・枠・待ち時間の残り（秒。スキルの動きの番号ごと）・MP を渡す */
  update(job: JobId, skills: JobSkillSave, slashLeft: number, thrustLeft: number, mp: number): void {
    const key = job + skills.slots.join(",") + Object.keys(skills.levels).length;
    if (key !== this.shown) {
      this.shown = key;
      this.job = job;
      this.impls = this.cells.map((cell, i) => {
        const id = skills.slots[i];
        const impl = slotSkill(job, skills, i)?.impl ?? null;
        cell.name.textContent = id ? (skillNode(job, id)?.name ?? "") : "空き";
        cell.btn.classList.toggle("empty", !impl);
        cell.text = "";
        return impl;
      });
    }
    this.cells.forEach((cell, i) => {
      const impl = this.impls[i];
      if (impl) this.show(cell, impl, impl === 1 ? slashLeft : thrustLeft, mp);
      else this.clear(cell);
    });
  }

  private clear(cell: Cell): void {
    cell.btn.classList.remove("lacking");
    if (cell.text === "" && cell.cover.style.height === "0px") return;
    cell.text = "";
    cell.time.textContent = "";
    cell.cover.style.height = "0px";
  }

  private show(cell: Cell, impl: SkillId, left: number, mp: number): void {
    const def = skillInfo(this.job, impl);
    cell.btn.classList.toggle("lacking", mp < def.mpCost);
    const text = left > 0 ? left.toFixed(1) : "";
    cell.cover.style.height = left > 0 ? `${(100 * left) / def.cooldown}%` : "0px";
    if (text === cell.text) return;
    cell.text = text;
    cell.time.textContent = text;
  }
}
