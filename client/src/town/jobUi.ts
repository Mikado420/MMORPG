import {
  JOB_DEFS,
  JOB_IDS,
  MAX_LEVEL,
  skillPointsSpent,
  skillResetCost,
  statPointsSpent,
  statResetCost,
  type EquipmentView,
  type JobChangeFailReason,
  type JobId,
  type JobResultMessage,
  type LevelSave,
  type SkillResetFailReason,
  type SkillResultMessage,
  type StatResetFailReason,
  type StatResultMessage,
} from "@mmorpg/shared";

/** 転職できなかった理由の表示 */
const FAIL_TEXT: Record<JobChangeFailReason, string> = {
  same: "いまの職業です",
  unknown: "その職業にはなれません",
  bag_full: "装備の袋がいっぱいで、外す武器を入れられません",
  far: "神官のそばで頼んでください",
  dead: "倒れている間は転職できません",
};

/** スキルの振り直しができなかった理由の表示 */
const RESET_FAIL_TEXT: Record<SkillResetFailReason, string> = {
  far: "神官のそばで頼んでください",
  gold: "お金が足りません",
  empty: "まだスキルポイントを振っていません",
  dead: "倒れている間は振り直せません",
};

/** ステータスの振り直しができなかった理由の表示 */
const STAT_RESET_FAIL_TEXT: Record<StatResetFailReason, string> = {
  far: "神官のそばで頼んでください",
  gold: "お金が足りません",
  empty: "まだステータスを振っていません",
  dead: "倒れている間は振り直せません",
};

/** 転職所の神官の「転職」の画面（スキルとステータスの振り直しもここ）。職業ごとのレベルを見せ、選んだ職業へ転職する（してよいかは server が決める） */
export class JobUi {
  /** 転職したいとき呼ばれる */
  onChange: (job: JobId) => void = () => {};
  /** 今の職業のスキルを振り直したいとき呼ばれる */
  onResetSkills: () => void = () => {};
  /** 今の職業のステータスを振り直したいとき呼ばれる */
  onResetStats: () => void = () => {};
  private reset = document.createElement("div");
  private resetStats = document.createElement("div");
  private box = document.createElement("div");
  private rows = document.createElement("div");
  private msg = document.createElement("div");
  private view: EquipmentView | null = null;
  /** 自分の今の職業とレベル（状態のメッセージから。戦うと増えるので、装備のメッセージの値より新しい） */
  private self: { job: JobId; level: number } | null = null;
  private shown = "";

  constructor() {
    this.box.id = "job-box";
    this.box.className = "ui-panel";
    this.box.hidden = true;
    const head = document.createElement("div");
    head.className = "enhance-head";
    head.innerHTML = `<span>転職</span>`;
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "閉じる";
    close.addEventListener("click", () => this.hide());
    head.appendChild(close);
    this.msg.className = "enhance-msg";
    this.reset.className = "enhance-row";
    this.resetStats.className = "enhance-row";
    this.box.append(head, this.rows, this.reset, this.resetStats, this.msg);
    document.body.appendChild(this.box);
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  show(): void {
    this.box.hidden = false;
    this.msg.textContent = "";
    this.msg.className = "enhance-msg";
    this.render();
  }

  hide(): void {
    this.box.hidden = true;
  }

  setEquipment(view: EquipmentView): void {
    this.view = view;
    this.render();
  }

  setSelf(self: { job: JobId; level: number }): void {
    if (this.self?.job === self.job && this.self.level === self.level) return;
    this.self = self;
    this.render();
  }

  /** server から転職の結果が届いたら呼ぶ */
  showResult(r: JobResultMessage): void {
    this.msg.className = "enhance-msg " + (r.ok ? "ok" : "err");
    if (!r.ok) {
      this.msg.textContent = FAIL_TEXT[r.reason];
      return;
    }
    const def = JOB_DEFS[r.job];
    this.msg.textContent = `${def.name}になった！ 装備は${def.weaponName}に持ちかえた`;
  }

  /** server からスキルの振り直しの結果が届いたら呼ぶ */
  showResetResult(r: SkillResultMessage): void {
    this.msg.className = "enhance-msg " + (r.ok ? "ok" : "err");
    this.msg.textContent = r.ok ? `スキルを振り直した（${r.cost ?? 0}G）` : (RESET_FAIL_TEXT[r.reason as SkillResetFailReason] ?? "");
  }

  /** server からステータスの振り直しの結果が届いたら呼ぶ */
  showStatResetResult(r: StatResultMessage): void {
    this.msg.className = "enhance-msg " + (r.ok ? "ok" : "err");
    this.msg.textContent = r.ok ? `ステータスを振り直した（${r.cost ?? 0}G）` : (STAT_RESET_FAIL_TEXT[r.reason as StatResetFailReason] ?? "");
  }

  /** 職業のレベル（今の職業は、いちばん新しい値） */
  private levelOf(job: JobId): LevelSave | null {
    if (!this.view) return null;
    const saved = this.view.jobs[job];
    return this.self?.job === job ? { ...saved, level: this.self.level } : saved;
  }

  private render(): void {
    const view = this.view;
    if (!view) return;
    const current = this.self?.job ?? view.job;
    const key = JSON.stringify([current, JOB_IDS.map((j) => this.levelOf(j)?.level), view.skills, view.stats]);
    if (key === this.shown && this.rows.childElementCount > 0) return;
    this.shown = key;
    this.rows.replaceChildren();
    for (const job of JOB_IDS) {
      const def = JOB_DEFS[job];
      const lv = this.levelOf(job);
      const row = document.createElement("div");
      row.className = "enhance-row";
      const info = document.createElement("div");
      const l1 = document.createElement("div");
      l1.textContent = `${def.name}　Lv ${lv ? (lv.level >= MAX_LEVEL ? `${lv.level}（最大）` : lv.level) : 1}${job === current ? "　（いまの職業）" : ""}`;
      const l2 = document.createElement("div");
      l2.className = "enhance-sub";
      l2.textContent = `${def.summary}（武器：${def.weaponName}）`;
      info.append(l1, l2);
      row.appendChild(info);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "転職する";
      b.disabled = job === current;
      b.addEventListener("click", () => this.onChange(job));
      row.appendChild(b);
      this.rows.appendChild(row);
    }
    this.renderReset(current, view);
    this.renderResetStats(current, view);
  }

  /** スキルの振り直し（今の職業。値段はレベル×20G） */
  private renderReset(job: JobId, view: EquipmentView): void {
    const cost = skillResetCost(this.levelOf(job)?.level ?? 1);
    const info = document.createElement("div");
    const l1 = document.createElement("div");
    l1.textContent = `スキルの振り直し（${JOB_DEFS[job].name}）　${cost}G`;
    const l2 = document.createElement("div");
    l2.className = "enhance-sub";
    l2.textContent = "振ったポイントが全部戻ります";
    info.append(l1, l2);
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "振り直す";
    b.disabled = skillPointsSpent(view.skills) === 0;
    b.addEventListener("click", () => this.onResetSkills());
    this.reset.replaceChildren(info, b);
  }

  /** ステータスの振り直し（今の職業。値段はスキルと同じ） */
  private renderResetStats(job: JobId, view: EquipmentView): void {
    const cost = statResetCost(this.levelOf(job)?.level ?? 1);
    const info = document.createElement("div");
    const l1 = document.createElement("div");
    l1.textContent = `ステータスの振り直し（${JOB_DEFS[job].name}）　${cost}G`;
    const l2 = document.createElement("div");
    l2.className = "enhance-sub";
    l2.textContent = "振ったポイントが全部戻ります";
    info.append(l1, l2);
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "振り直す";
    b.disabled = statPointsSpent(view.stats) === 0;
    b.addEventListener("click", () => this.onResetStats());
    this.resetStats.replaceChildren(info, b);
  }
}
