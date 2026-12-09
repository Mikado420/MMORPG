import "./statPanel.css";
import {
  JOB_DEFS,
  STAT_CRIT_PER_POINT,
  STAT_DEFENSE_PER_POINT,
  STAT_EVADE_PER_POINT,
  STAT_HP_PER_POINT,
  STAT_IDS,
  STAT_MP_PER_POINT,
  STAT_NAMES,
  STAT_POWER_PER_POINT,
  STAT_SPEED_PER_POINT,
  copyStats,
  emptyStats,
  jobMaxMp,
  playerStats,
  recommendedStats,
  statAttackSpeed,
  statCritChance,
  statEvadeChance,
  statPoints,
  statPointsSpent,
  statPowerMult,
  totalEquipBonus,
  type EquipmentView,
  type JobId,
  type StatId,
  type StatResultMessage,
  type StatSave,
} from "@mmorpg/shared";

const pct = (v: number): string => `${Math.round(v * 1000) / 10}%`;

/** 1ポイントで何が上がるか */
const STAT_EFFECT: Record<StatId, string> = {
  str: `近接の攻撃 +${pct(STAT_POWER_PER_POINT)}`,
  dex: `弓の攻撃 +${pct(STAT_POWER_PER_POINT)}／会心率 +${pct(STAT_CRIT_PER_POINT)}`,
  agi: `攻撃の速さ +${pct(STAT_SPEED_PER_POINT)}／回避率 +${pct(STAT_EVADE_PER_POINT)}`,
  int: `魔法・回復 +${pct(STAT_POWER_PER_POINT)}／最大MP +${STAT_MP_PER_POINT}`,
  vit: `最大HP +${pct(STAT_HP_PER_POINT)}／防御 +${pct(STAT_DEFENSE_PER_POINT)}`,
};

const FAIL_TEXT: Record<string, string> = {
  invalid: "その振り方はできません",
  points: "ポイントが足りません",
};

/** 最終的な強さの1行ぶん */
interface Final {
  attack: number;
  defense: number;
  maxHp: number;
  maxMp: number;
  crit: number;
  evade: number;
  speed: number;
}

/**
 * ステータスのタブ。＋で仮に振り、決定を押すまでは取り消せる（振ってよいかは server が決める）。
 * 振るとその場で、最終的な強さがどう変わるかを見せる
 */
export class StatPanel {
  /** 振っていないポイントが変わったとき呼ばれる（メニューのボタンの印に使う） */
  onPoints: (left: number) => void = () => {};
  onAlloc: (add: Partial<StatSave>) => void = () => {};
  private rows = document.createElement("div");
  private finals = document.createElement("div");
  private head = document.createElement("div");
  private msg = document.createElement("div");
  private btns = document.createElement("div");
  private job: JobId = "swordsman";
  private level = 1;
  private view: EquipmentView | null = null;
  /** 決定を押す前の、仮に振った数 */
  private pending: StatSave = emptyStats();
  private shown = "";

  constructor(page: HTMLElement) {
    page.classList.add("stat-page");
    this.head.className = "sp-head";
    this.rows.className = "sp-rows";
    this.finals.className = "sp-finals";
    this.msg.className = "st-msg";
    this.btns.className = "sp-btns";
    const left = document.createElement("div");
    left.className = "sp-left";
    left.append(this.head, this.rows, this.btns, this.msg);
    page.append(left, this.finals);
    this.render();
  }

  /** 職業・レベル・今の振り方を渡す（毎フレーム呼んでよい。変わったときだけ描き直す）。view が null なら server につながっていない */
  set(job: JobId, level: number, view: EquipmentView | null): void {
    const key = JSON.stringify([job, level, view?.stats, view?.equipment]);
    if (key === this.shown) return;
    const wasStats = JSON.stringify(this.view?.stats);
    this.shown = key;
    if (job !== this.job || JSON.stringify(view?.stats) !== wasStats) this.pending = emptyStats();
    this.job = job;
    this.level = level;
    this.view = view;
    this.onPoints(view ? statPoints(level) - statPointsSpent(view.stats) : 0);
    this.render();
  }

  /** server から結果が届いたら呼ぶ（だめだったときだけ理由を出す） */
  showResult(r: StatResultMessage): void {
    if (r.ok || r.action === "reset") return;
    this.msg.textContent = FAIL_TEXT[r.reason] ?? "";
  }

  /** タブを開いたとき、前の失敗の表示を消す */
  reset(): void {
    this.msg.textContent = "";
  }

  private base(): StatSave {
    return this.view?.stats ?? emptyStats();
  }

  private merged(): StatSave {
    const s = copyStats(this.base());
    for (const id of STAT_IDS) s[id] += this.pending[id];
    return s;
  }

  private left(): number {
    return statPoints(this.level) - statPointsSpent(this.merged());
  }

  private final(s: StatSave): Final {
    const equip = this.view ? totalEquipBonus(this.view.equipment) : { attack: 0, defense: 0 };
    const p = playerStats(this.job, this.level, s, equip);
    return {
      attack: Math.round(p.attack * statPowerMult(this.job, s)),
      defense: p.defense,
      maxHp: p.maxHp,
      maxMp: jobMaxMp(this.job, s),
      crit: statCritChance(s),
      evade: statEvadeChance(s),
      speed: statAttackSpeed(s),
    };
  }

  private add(id: StatId, n: number): void {
    if (n > 0 && this.left() <= 0) return;
    if (n < 0 && this.pending[id] <= 0) return;
    this.pending[id] += n;
    this.msg.textContent = "";
    this.render();
  }

  private recommend(): void {
    const add = recommendedStats(this.job, this.level, this.merged());
    for (const id of STAT_IDS) this.pending[id] += add[id];
    this.msg.textContent = "";
    this.render();
  }

  private confirm(): void {
    const add: Partial<StatSave> = {};
    for (const id of STAT_IDS) if (this.pending[id] > 0) add[id] = this.pending[id];
    this.onAlloc(add);
  }

  private button(text: string, cls: string, on: () => void, disabled = false): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    b.disabled = disabled;
    b.addEventListener("click", on);
    return b;
  }

  private render(): void {
    const online = this.view !== null;
    const left = this.left();
    const dirty = statPointsSpent(this.pending) > 0;
    this.head.innerHTML = `${JOB_DEFS[this.job].name}　Lv ${this.level}　残りポイント <b>${left}</b>`;
    this.rows.replaceChildren();
    for (const id of STAT_IDS) {
      const row = document.createElement("div");
      row.className = "sp-row";
      const info = document.createElement("div");
      info.className = "sp-info";
      const name = document.createElement("div");
      const p = this.pending[id];
      name.innerHTML = `<b>${STAT_NAMES[id]}</b>　${this.base()[id]}${p > 0 ? ` <span class="sp-up">+${p}</span>` : ""}`;
      const eff = document.createElement("div");
      eff.className = "sp-eff";
      eff.textContent = STAT_EFFECT[id];
      info.append(name, eff);
      row.append(
        info,
        this.button("−", "sp-step", () => this.add(id, -1), !online || p <= 0),
        this.button("＋", "sp-step", () => this.add(id, 1), !online || left <= 0),
      );
      this.rows.appendChild(row);
    }
    this.btns.replaceChildren(
      this.button("決定", "sp-ok", () => this.confirm(), !dirty),
      this.button("取り消し", "", () => {
        this.pending = emptyStats();
        this.render();
      }, !dirty),
      this.button("おすすめ振り", "", () => this.recommend(), !online || left <= 0),
    );
    this.renderFinals();
  }

  /** 最終的な強さ。仮に振ったぶんで変わるものは、「いま → 振ったあと」で見せる */
  private renderFinals(): void {
    const a = this.final(this.base());
    const b = this.final(this.merged());
    const lines: [string, string, string][] = [
      ["攻撃", String(a.attack), String(b.attack)],
      ["防御", String(a.defense), String(b.defense)],
      ["最大HP", String(a.maxHp), String(b.maxHp)],
      ["最大MP", String(a.maxMp), String(b.maxMp)],
      ["会心率", pct(a.crit), pct(b.crit)],
      ["回避率", pct(a.evade), pct(b.evade)],
      ["攻撃の速さ", `+${pct(a.speed)}`, `+${pct(b.speed)}`],
    ];
    const h = document.createElement("div");
    h.className = "sp-title";
    h.textContent = "いまの強さ";
    this.finals.replaceChildren(h);
    for (const [label, from, to] of lines) {
      const row = document.createElement("div");
      row.className = "sp-final";
      row.innerHTML = `<span>${label}</span><span>${from === to ? from : `${from} → <b class="sp-up">${to}</b>`}</span>`;
      this.finals.appendChild(row);
    }
  }
}
