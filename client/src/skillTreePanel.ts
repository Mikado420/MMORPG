import "./skillTree.css";
import {
  JOB_DEFS,
  SKILL_SLOT_COUNT,
  SKILL_TREES,
  isSkillReady,
  skillLevelOf,
  skillMaxLevel,
  skillNode,
  skillPointsLeft,
  skillUpBlock,
  type JobId,
  type JobSkillSave,
  type SkillNodeDef,
  type SkillResultMessage,
} from "@mmorpg/shared";
import { isTyping } from "./input";

/** 操作できなかった理由の表示 */
const FAIL_TEXT: Record<string, string> = {
  unknown: "そのスキルはありません",
  not_ready: "まだ使えないスキルです",
  max: "これ以上は上げられません",
  level: "レベルが足りません",
  requires: "前のスキルのレベルが足りません",
  points: "スキルポイントが足りません",
  bad_slot: "その枠はありません",
  not_active: "枠に入れられるのはアクティブのスキルだけです",
  not_learned: "まだ覚えていないスキルです",
};

/**
 * スキルツリーの画面（右上の「スキル」ボタンか K キーで開く）。
 * まとまりごとに列に並べ、「＋」でスキルを上げ、「1〜4」で枠にセットする（してよいかは server が決める）
 */
export class SkillTreePanel {
  onUp: (id: string) => void = () => {};
  onSlot: (slot: number, id: string | null) => void = () => {};
  private btn = document.createElement("button");
  private panel = document.createElement("div");
  private title = document.createElement("span");
  private cols = document.createElement("div");
  private msg = document.createElement("div");
  private job: JobId = "swordsman";
  private level = 1;
  private skills: JobSkillSave | null = null;
  private shown = "";

  constructor() {
    this.btn.id = "skill-tree-btn";
    this.btn.className = "ui-btn";
    this.btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.toggle();
    });
    this.panel.id = "skill-tree";
    this.panel.className = "ui-panel";
    this.panel.hidden = true;
    const head = document.createElement("div");
    head.className = "st-head";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "閉じる";
    close.addEventListener("click", () => this.toggle());
    head.append(this.title, close);
    this.cols.className = "st-cols";
    this.msg.className = "st-msg";
    this.panel.append(head, this.msg, this.cols);
    document.body.append(this.btn, this.panel);
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyK" && !e.repeat && !isTyping(e)) this.toggle();
    });
    this.renderButton();
  }

  /** 職業・レベル・育て方を渡す（毎フレーム呼んでよい。変わったときだけ描き直す）。skills が null なら server につながっていない */
  set(job: JobId, level: number, skills: JobSkillSave | null): void {
    const key = JSON.stringify([job, level, skills]);
    if (key === this.shown) return;
    if (job !== this.job) this.msg.textContent = "";
    this.shown = key;
    this.job = job;
    this.level = level;
    this.skills = skills;
    this.renderButton();
    if (!this.panel.hidden) this.render();
  }

  /** server から結果が届いたら呼ぶ（だめだったときだけ理由を出す） */
  showResult(r: SkillResultMessage): void {
    if (r.ok || r.action === "reset") return;
    this.msg.textContent = FAIL_TEXT[r.reason] ?? "";
  }

  private toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (this.panel.hidden) return;
    this.msg.textContent = "";
    if (document.pointerLockElement) document.exitPointerLock();
    this.render();
  }

  private renderButton(): void {
    const left = this.skills ? skillPointsLeft(this.level, this.skills) : 0;
    this.btn.textContent = left > 0 ? `スキル ${left}` : "スキル";
    this.btn.classList.toggle("has-points", left > 0);
  }

  private render(): void {
    const s = this.skills;
    this.title.textContent = s
      ? `スキル（${JOB_DEFS[this.job].name}）　残りポイント ${skillPointsLeft(this.level, s)}`
      : "スキル（オフラインでは振れません）";
    const groups = new Map<string, SkillNodeDef[]>();
    for (const node of SKILL_TREES[this.job]) groups.set(node.group, [...(groups.get(node.group) ?? []), node]);
    this.cols.replaceChildren();
    for (const [name, nodes] of groups) {
      const col = document.createElement("div");
      col.className = "st-col";
      const h = document.createElement("div");
      h.className = "st-group";
      h.textContent = name;
      col.appendChild(h);
      for (const node of nodes) col.appendChild(this.card(node, s));
      this.cols.appendChild(col);
    }
  }

  private card(node: SkillNodeDef, s: JobSkillSave | null): HTMLElement {
    const lv = s ? skillLevelOf(s, node.id) : 0;
    const card = document.createElement("div");
    card.className = "st-card";
    card.classList.toggle("learned", lv > 0);
    const top = document.createElement("div");
    top.className = "st-top";
    const name = document.createElement("span");
    name.className = "st-name";
    const tag = node.kind === "passive" ? "（P）" : node.kind === "attack" ? "（通常攻撃）" : "";
    name.textContent = node.name + tag;
    const lvText = document.createElement("span");
    lvText.className = "st-lv";
    lvText.textContent = `${lv}/${skillMaxLevel(node)}`;
    top.append(name, lvText);
    const sub = document.createElement("div");
    sub.className = "st-sub";
    sub.textContent = this.condition(node, s);
    card.append(top, sub);
    if (!s) return card;
    const row = document.createElement("div");
    row.className = "st-row";
    const up = document.createElement("button");
    up.type = "button";
    up.className = "st-up";
    up.textContent = "＋";
    up.disabled = skillUpBlock(this.job, this.level, s, node.id) !== null;
    up.addEventListener("click", () => this.onUp(node.id));
    row.appendChild(up);
    if (node.kind === "active" && lv > 0 && isSkillReady(node)) {
      for (let i = 0; i < SKILL_SLOT_COUNT; i++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "st-slot";
        const here = s.slots[i] === node.id;
        b.classList.toggle("on", here);
        b.textContent = String(i + 1);
        b.addEventListener("click", () => this.onSlot(i, here ? null : node.id));
        row.appendChild(b);
      }
    }
    card.appendChild(row);
    return card;
  }

  /** 説明と、まだ上げられない理由（解放レベル・前提） */
  private condition(node: SkillNodeDef, s: JobSkillSave | null): string {
    if (!isSkillReady(node)) return "準備中";
    const need: string[] = [];
    if (this.level < node.unlockLevel) need.push(`Lv${node.unlockLevel}から`);
    for (const r of node.requires) {
      if (!s || skillLevelOf(s, r.id) < r.level) need.push(`${skillNode(this.job, r.id)?.name ?? ""}Lv${r.level}`);
    }
    return need.length > 0 ? `必要：${need.join("・")}` : node.summary;
  }
}
