import "./skillTree.css";
import {
  EXT_SKILL_DEFS,
  JOB_DEFS,
  SKILL_SLOT_COUNT,
  SKILL_TREES,
  isSkillReady,
  passiveValue,
  skillInfo,
  skillLevelOf,
  skillMaxLevel,
  skillNode,
  skillPointsLeft,
  skillPowerScale,
  skillUpBlock,
  type JobId,
  type JobSkillSave,
  type SkillNodeDef,
  type SkillResultMessage,
} from "@mmorpg/shared";
import { skillIconHtml } from "./menu/skillIcons";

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

const SVG_NS = "http://www.w3.org/2000/svg";
const KIND_TEXT = { active: "アクティブ", passive: "パッシブ", attack: "通常攻撃" } as const;

/**
 * スキルのタブ。まとまりごとの列にスキルを並べて前提の線でつなぎ、タップで右に説明を出す。
 * 「レベルを上げる」と、枠（1〜4）へのセットができる（してよいかは server が決める）
 */
export class SkillTreePanel {
  /** ポイントが残っているかが変わったとき呼ばれる（メニューのボタンの印に使う） */
  onPoints: (left: number) => void = () => {};
  onUp: (id: string) => void = () => {};
  onSlot: (slot: number, id: string | null) => void = () => {};
  private tree = document.createElement("div");
  private detail = document.createElement("div");
  private msg = document.createElement("div");
  private job: JobId = "swordsman";
  private level = 1;
  private skills: JobSkillSave | null = null;
  private shown = "";
  private selected: string | null = null;

  constructor(page: HTMLElement) {
    page.classList.add("skill-page");
    const left = document.createElement("div");
    left.className = "st-left";
    this.tree.className = "st-tree";
    this.msg.className = "st-msg";
    left.append(this.tree, this.msg);
    this.detail.className = "menu-detail";
    page.append(left, this.detail);
    this.render();
  }

  /** 職業・レベル・育て方を渡す（毎フレーム呼んでよい。変わったときだけ描き直す）。skills が null なら server につながっていない */
  set(job: JobId, level: number, skills: JobSkillSave | null): void {
    const key = JSON.stringify([job, level, skills]);
    if (key === this.shown) return;
    this.shown = key;
    if (job !== this.job) {
      this.msg.textContent = "";
      this.selected = null;
    }
    this.job = job;
    this.level = level;
    this.skills = skills;
    this.onPoints(skills ? skillPointsLeft(level, skills) : 0);
    this.render();
  }

  /** server から結果が届いたら呼ぶ（だめだったときだけ理由を出す） */
  showResult(r: SkillResultMessage): void {
    if (r.ok || r.action === "reset") return;
    this.msg.textContent = FAIL_TEXT[r.reason] ?? "";
  }

  /** タブを開いたとき、前の失敗の表示を消す */
  reset(): void {
    this.msg.textContent = "";
  }

  private render(): void {
    const groups = new Map<string, SkillNodeDef[]>();
    for (const node of SKILL_TREES[this.job]) groups.set(node.group, [...(groups.get(node.group) ?? []), node]);
    const pos = new Map<string, { col: number; row: number }>();
    let col = 0;
    let rows = 1;
    this.tree.replaceChildren();
    for (const [name, nodes] of groups) {
      const h = document.createElement("div");
      h.className = "st-group";
      h.textContent = name;
      h.style.gridArea = `1 / ${col + 1}`;
      this.tree.appendChild(h);
      nodes.forEach((n, row) => {
        pos.set(n.id, { col, row });
        rows = Math.max(rows, row + 1);
      });
      col++;
    }
    this.tree.style.setProperty("--cols", String(col));
    this.tree.style.setProperty("--rows", String(rows));
    this.tree.appendChild(this.lines(pos, col, rows));
    for (const node of SKILL_TREES[this.job]) this.tree.appendChild(this.cell(node, pos.get(node.id)!));
    this.renderDetail();
  }

  /** 前提の線。習っていないスキルへの線は点線 */
  private lines(pos: Map<string, { col: number; row: number }>, cols: number, rows: number): SVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "st-lines");
    svg.setAttribute("viewBox", `0 0 ${cols} ${rows}`);
    svg.setAttribute("preserveAspectRatio", "none");
    for (const node of SKILL_TREES[this.job]) {
      const to = pos.get(node.id)!;
      for (const r of node.requires) {
        const found = pos.get(r.id);
        if (!found) continue;
        // 同じ列の前提は、すぐ上のスキルへつなぐ（間のスキルを線が突き抜けないように）
        const from = found.col === to.col ? { col: found.col, row: to.row - 1 } : found;
        const path = document.createElementNS(SVG_NS, "path");
        // 前提のスキルから横に進み、そのあと下へ
        path.setAttribute("d", `M${from.col + 0.5} ${from.row + 0.3} H${to.col + 0.5} V${to.row + 0.3}`);
        const on = this.skills && skillLevelOf(this.skills, node.id) > 0;
        path.setAttribute("class", on ? "st-line on" : "st-line");
        svg.appendChild(path);
      }
    }
    return svg;
  }

  private cell(node: SkillNodeDef, p: { col: number; row: number }): HTMLElement {
    const s = this.skills;
    const lv = s ? skillLevelOf(s, node.id) : 0;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "st-node";
    el.style.gridArea = `${p.row + 2} / ${p.col + 1}`;
    el.classList.toggle("learned", lv > 0);
    el.classList.toggle("passive", node.kind === "passive");
    el.classList.toggle("on", node.id === this.selected);
    el.classList.toggle("locked", lv === 0 && (!s || skillUpBlock(this.job, this.level, s, node.id) !== null));
    el.innerHTML = `<span class="st-medal">${skillIconHtml(node)}</span><span class="st-name">${node.name} <b>${lv}/${skillMaxLevel(node)}</b></span>`;
    el.addEventListener("click", () => {
      this.selected = node.id;
      this.render();
    });
    return el;
  }

  private renderDetail(): void {
    this.detail.replaceChildren();
    const s = this.skills;
    const node = this.selected ? skillNode(this.job, this.selected) : undefined;
    const points = document.createElement("div");
    points.className = "st-points";
    points.textContent = s ? `${JOB_DEFS[this.job].name}　残り ◆ ${skillPointsLeft(this.level, s)}` : "オフラインでは振れません";
    this.detail.appendChild(points);
    if (!node) {
      const p = document.createElement("p");
      p.className = "menu-hint";
      p.textContent = "スキルをタップすると説明が出ます";
      this.detail.appendChild(p);
      return;
    }
    const lv = s ? skillLevelOf(s, node.id) : 0;
    const max = skillMaxLevel(node);
    const head = document.createElement("div");
    head.className = "menu-detail-head";
    head.innerHTML = `<span class="menu-detail-icon">${skillIconHtml(node)}</span>`;
    const title = document.createElement("div");
    title.innerHTML = `<div class="menu-detail-name"></div><div class="menu-detail-sub">${KIND_TEXT[node.kind]}</div>`;
    title.querySelector(".menu-detail-name")!.textContent = `${node.name}　Lv ${lv} / ${max}`;
    head.appendChild(title);
    const text = document.createElement("p");
    text.textContent = isSkillReady(node) ? node.summary : "準備中のスキルです";
    this.detail.append(head, text, ...this.numbers(node, lv, max), ...this.actions(node, lv, s));
  }

  /** MP・待ち時間・次のレベルでの変わり方 */
  private numbers(node: SkillNodeDef, lv: number, max: number): HTMLElement[] {
    const out: string[] = [];
    const info = node.impl !== undefined ? skillInfo(this.job, node.impl) : node.ext ? EXT_SKILL_DEFS[node.ext] : null;
    if (info && node.kind === "active") out.push(`MP ${info.mpCost} ／ 待ち時間 ${info.cooldown}秒`);
    const need = this.condition(node);
    if (need) out.push(need);
    if (isSkillReady(node) && lv < max && (node.kind === "passive" || lv > 0)) {
      const now = node.kind === "passive" ? this.passiveGain(node, lv) : Math.round((skillPowerScale(lv) - 1) * 100);
      const next = node.kind === "passive" ? this.passiveGain(node, lv + 1) : Math.round((skillPowerScale(lv + 1) - 1) * 100);
      const label = node.kind === "passive" ? "効果" : "威力";
      if (node.kind === "passive" || node.impl !== undefined || node.ext) out.push(`次のレベル：${label} +${now}% → +${next}%`);
    }
    return out.map((t) => {
      const p = document.createElement("div");
      p.className = "st-line-text";
      p.textContent = t;
      return p;
    });
  }

  private passiveGain(node: SkillNodeDef, lv: number): number {
    if (!node.passive || lv <= 0) return 0;
    return Math.round(passiveValue(this.job, { levels: { [node.id]: lv }, slots: [] }, node.passive) * 100);
  }

  /** 解放レベルと前提（まだ上げられないときの理由） */
  private condition(node: SkillNodeDef): string {
    const s = this.skills;
    const need: string[] = [];
    if (this.level < node.unlockLevel) need.push(`Lv${node.unlockLevel}から`);
    for (const r of node.requires) {
      if (!s || skillLevelOf(s, r.id) < r.level) need.push(`${skillNode(this.job, r.id)?.name ?? ""}Lv${r.level}`);
    }
    return need.length > 0 ? `必要：${need.join("・")}` : "";
  }

  private actions(node: SkillNodeDef, lv: number, s: JobSkillSave | null): HTMLElement[] {
    if (!s) return [];
    const up = document.createElement("button");
    up.type = "button";
    up.className = "menu-main-btn";
    up.textContent = lv >= skillMaxLevel(node) ? "最大レベル" : "レベルを上げる";
    up.disabled = skillUpBlock(this.job, this.level, s, node.id) !== null;
    up.addEventListener("click", () => this.onUp(node.id));
    const out: HTMLElement[] = [up];
    if (node.kind === "active" && lv > 0 && isSkillReady(node)) {
      const row = document.createElement("div");
      row.className = "st-slots";
      row.append(Object.assign(document.createElement("span"), { textContent: "枠にセット" }));
      for (let i = 0; i < SKILL_SLOT_COUNT; i++) {
        const b = document.createElement("button");
        b.type = "button";
        const here = s.slots[i] === node.id;
        b.classList.toggle("on", here);
        b.textContent = String(i + 1);
        b.addEventListener("click", () => this.onSlot(i, here ? null : node.id));
        row.appendChild(b);
      }
      out.push(row);
    }
    return out;
  }
}
