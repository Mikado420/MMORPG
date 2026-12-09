import { audio } from "./audio/audio";
import {
  EXT_SKILL_DEFS,
  SKILL_SLOT_COUNT,
  skillInfo,
  skillNode,
  slotSkill,
  type ExtSkillId,
  type JobId,
  type JobSkillSave,
  type SkillId,
  type SlotSkill,
} from "@mmorpg/shared";
import type { InputState } from "./input";
import { skillIconHtml } from "./menu/skillIcons";

interface Cell {
  btn: HTMLElement;
  icon: HTMLElement;
  mp: HTMLElement;
  name: HTMLElement;
  cover: HTMLElement;
  time: HTMLElement;
  text: string;
}

const SKILL_NAME_HOLD_MS = 400;

function slotMpCost(job: JobId, slot: SlotSkill): number {
  return slot.impl ? skillInfo(job, slot.impl).mpCost : EXT_SKILL_DEFS[slot.ext].mpCost;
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
  /** 枠ごとの、新しいスキル（スキルツリー）の種類（なければ null） */
  private exts: (ExtSkillId | null)[] = [];
  private input: InputState;
  private job: JobId = "swordsman";
  /** 空き枠の「＋」を押したとき（スキルのメニューを開く） */
  onEmptyTap: () => void = () => {};
  private nameTimer = 0;
  /** 指を離したときに使う枠（なければ 0） */
  private pending = 0;

  constructor(input: InputState) {
    this.input = input;
    const root = document.createElement("div");
    root.id = "skill-bar";
    if (window.matchMedia("(pointer: coarse)").matches) root.classList.add("touch");
    for (let i = 0; i < SKILL_SLOT_COUNT; i++) {
      const btn = document.createElement("button");
      btn.className = `skill-btn skill-${i + 1}`;
      btn.innerHTML = `<span class="skill-icon"></span><span class="skill-plus">＋</span><span class="skill-cover"></span><span class="skill-time"></span><span class="skill-mp"></span><span class="skill-key">${i + 1}</span><span class="skill-name"></span>`;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (btn.classList.contains("empty")) {
          this.onEmptyTap();
          return;
        }
        // 溜めるスキルは押した瞬間から。ふつうのスキルは、指を離したときに使う（長押しは名前を見るだけ）
        const charge = input.chargeSlots.has(i + 1);
        if (charge) input.pressSkill(i + 1);
        this.pending = charge ? 0 : i + 1;
        // 長押しで名前を出す
        window.clearTimeout(this.nameTimer);
        this.nameTimer = window.setTimeout(() => {
          btn.classList.add("show-name");
          if (this.pending === i + 1) this.pending = 0;
        }, SKILL_NAME_HOLD_MS);
      });
      const release = (e: Event): void => {
        window.clearTimeout(this.nameTimer);
        btn.classList.remove("show-name");
        if (this.pending === i + 1 && e.type === "pointerup") input.pressSkill(i + 1);
        this.pending = 0;
        input.releaseSkill(i + 1);
      };
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("pointerleave", release);
      root.appendChild(btn);
      this.cells.push({
        btn,
        icon: btn.querySelector<HTMLElement>(".skill-icon")!,
        mp: btn.querySelector<HTMLElement>(".skill-mp")!,
        name: btn.querySelector<HTMLElement>(".skill-name")!,
        cover: btn.querySelector<HTMLElement>(".skill-cover")!,
        time: btn.querySelector<HTMLElement>(".skill-time")!,
        text: "",
      });
    }
    document.body.appendChild(root);
  }

  /** 毎フレーム呼ぶ。職業・枠・待ち時間の残り（秒。スキルの動きの番号ごと）・MP を渡す */
  update(job: JobId, skills: JobSkillSave, slashLeft: number, thrustLeft: number, mp: number, extLeft: (id: ExtSkillId) => number): void {
    const key = job + skills.slots.join(",") + Object.keys(skills.levels).length;
    if (key !== this.shown) {
      this.shown = key;
      this.job = job;
      this.exts = [];
      this.input.chargeSlots.clear();
      this.impls = this.cells.map((cell, i) => {
        const id = skills.slots[i];
        const slot = slotSkill(job, skills, i);
        const impl = slot?.impl ?? null;
        this.exts[i] = slot?.ext ?? null;
        if (slot?.ext && EXT_SKILL_DEFS[slot.ext].charge) this.input.chargeSlots.add(i + 1);
        const node = id ? skillNode(job, id) : undefined;
        cell.name.textContent = node?.name ?? "";
        cell.icon.innerHTML = node && slot ? skillIconHtml(node) : "";
        cell.mp.textContent = slot ? String(slotMpCost(job, slot)) : "";
        cell.btn.classList.toggle("empty", !slot);
        cell.text = "";
        return impl;
      });
    }
    this.cells.forEach((cell, i) => {
      const impl = this.impls[i];
      const ext = this.exts[i];
      if (impl) this.show(cell, skillInfo(job, impl), impl === 1 ? slashLeft : thrustLeft, mp);
      else if (ext) this.show(cell, EXT_SKILL_DEFS[ext], extLeft(ext), mp, i + 1);
      else this.clear(cell);
    });
  }

  private clear(cell: Cell): void {
    cell.btn.classList.remove("lacking");
    if (cell.text === "" && !cell.cover.style.getPropertyValue("--lit")) return;
    cell.text = "";
    cell.time.textContent = "";
    cell.cover.style.removeProperty("--lit");
  }

  private show(cell: Cell, def: { mpCost: number; cooldown: number }, left: number, mp: number, slot = 0): void {
    cell.btn.classList.toggle("lacking", mp < def.mpCost);
    // 溜めているあいだは、溜めた段階を出す
    const stage = slot > 0 && this.input.chargingSlot === slot ? this.input.chargeStage() : -1;
    cell.btn.classList.toggle("charging", stage >= 0);
    const text = stage >= 0 ? "溜" + "●".repeat(stage + 1) : left > 0 ? left.toFixed(1) : "";
    // 暗い扇形が、時計回りに減っていく
    if (left > 0) cell.cover.style.setProperty("--lit", `${360 * (1 - left / def.cooldown)}deg`);
    else cell.cover.style.removeProperty("--lit");
    if (text === cell.text) return;
    cell.text = text;
    cell.time.textContent = text;
    // 溜めの段階が上がるたびに、高くなる音
    if (stage >= 0) audio.play("charge", { pitch: 1 + stage * 0.22 });
  }
}
