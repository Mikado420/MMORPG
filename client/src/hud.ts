import { expToNext, MAX_LEVEL } from "@mmorpg/shared";
import type { NetStatus } from "./net/network";

/** 画面左上の、接続の状態と、自分の HP・MP・レベルと経験値の表示 */
export class Hud {
  private el: HTMLDivElement;
  private text = "";
  private hpFill: HTMLDivElement;
  private hpText: HTMLDivElement;
  private hpLabel = "";
  private mpFill: HTMLDivElement;
  private mpText: HTMLDivElement;
  private mpLabel = "";
  private expFill: HTMLDivElement;
  private expEl: HTMLDivElement;
  private nameEl: HTMLElement;
  private jobEl: HTMLElement;
  private expLabel = "";
  private deathEl: HTMLDivElement;
  private deathLabel = "";
  private hpEl: HTMLDivElement;
  private poisonEl: HTMLDivElement;
  private poisonLabel = "";
  private marchEl: HTMLDivElement;
  private marchLabel = "";

  constructor() {
    this.el = document.createElement("div");
    this.el.id = "net-status";
    document.body.appendChild(this.el);

    const card = document.createElement("div");
    card.id = "hud-card";
    card.className = "ui-panel";
    card.innerHTML =
      `<div class="hud-head"><span class="hud-name ui-title"></span><span class="hud-job"></span></div>` +
      `<div class="hud-row"><i class="hud-gem hp"></i>${bar("hp")}</div>` +
      `<div class="hud-row"><i class="hud-gem mp"></i>${bar("mp")}</div>` +
      `<div id="self-exp" class="ui-bar"><div id="self-exp-fill" class="ui-bar-fill"></div></div>`;
    document.body.appendChild(card);
    const q = <T extends HTMLElement>(sel: string): T => card.querySelector<T>(sel)!;
    this.nameEl = q(".hud-name");
    this.jobEl = q(".hud-job");
    this.hpEl = q("#self-hp");
    this.hpFill = q("#self-hp-fill");
    this.hpText = q("#self-hp-text");
    this.mpFill = q("#self-mp-fill");
    this.mpText = q("#self-mp-text");
    this.expEl = q("#self-exp");
    this.expFill = q("#self-exp-fill");

    this.deathEl = document.createElement("div");
    this.deathEl.id = "death-screen";
    this.deathEl.hidden = true;
    document.body.appendChild(this.deathEl);

    this.poisonEl = document.createElement("div");
    this.poisonEl.id = "poison-badge";
    this.poisonEl.className = "ui-chip";
    this.poisonEl.hidden = true;
    document.body.appendChild(this.poisonEl);

    this.marchEl = document.createElement("div");
    this.marchEl.id = "march-badge";
    this.marchEl.className = "ui-chip";
    this.marchEl.hidden = true;
    document.body.appendChild(this.marchEl);
  }

  /** 戦いの行進曲で攻撃力が上がっているあいだ、残りの秒数を出す（0 なら消す） */
  showMarch(sec: number): void {
    const text = sec > 0 ? `♪ 攻撃力アップ ${sec}秒` : "";
    if (text === this.marchLabel) return;
    this.marchLabel = text;
    this.marchEl.hidden = text === "";
    this.marchEl.textContent = text;
  }

  /** 毒のあいだ、HP のバーを紫にして、残りの秒数を出す（0 なら消す） */
  showPoison(sec: number): void {
    const text = sec > 0 ? `毒 ${sec}秒（アンチドートで治る）` : "";
    if (text === this.poisonLabel) return;
    this.poisonLabel = text;
    this.poisonEl.hidden = text === "";
    this.poisonEl.textContent = text;
    this.hpEl.classList.toggle("poisoned", sec > 0);
  }

  /** 倒れたあとに復活する場所の名前（洞窟の中では洞窟の入口） */
  respawnPlace = "王都";

  /** 倒れているあいだ、画面を暗くして復活までの秒数を出す（0 なら消す） */
  showDeath(respawnLeft: number): void {
    const text = respawnLeft > 0 ? `倒れた…\n${this.respawnPlace}で復活まで ${Math.ceil(respawnLeft)} 秒` : "";
    if (text === this.deathLabel) return;
    this.deathLabel = text;
    this.deathEl.hidden = text === "";
    this.deathEl.textContent = text;
  }

  show(status: NetStatus, playerCount: number): void {
    this.set(label(status, playerCount));
  }

  /** 自分の HP のバー */
  showHp(hp: number, maxHp: number): void {
    const text = `${hp} / ${maxHp}`;
    if (text === this.hpLabel) return;
    this.hpLabel = text;
    this.hpText.textContent = text;
    this.hpFill.style.width = `${(100 * Math.max(0, hp)) / maxHp}%`;
  }

  /** 自分の MP のバー */
  showMp(mp: number, maxMp: number): void {
    const now = Math.floor(mp);
    const text = `${now} / ${maxMp}`;
    if (text === this.mpLabel) return;
    this.mpLabel = text;
    this.mpText.textContent = text;
    this.mpFill.style.width = `${(100 * Math.max(0, mp)) / maxMp}%`;
  }

  /** 自分の名前（空ならオフライン） */
  setName(name: string): void {
    this.nameEl.textContent = name || "冒険者";
  }

  /** 自分の職業と、そのレベルと経験値のバー */
  showLevel(jobName: string, level: number, exp: number): void {
    const need = expToNext(level);
    const text = level >= MAX_LEVEL ? `${jobName} ・ Lv ${level}（最大）` : `${jobName} ・ Lv ${level}`;
    const key = `${text}/${exp}`;
    if (key === this.expLabel) return;
    this.expLabel = key;
    this.jobEl.textContent = text;
    this.expEl.title = level >= MAX_LEVEL ? "" : `EXP ${exp} / ${need}`;
    this.expFill.style.width = need > 0 ? `${(100 * exp) / need}%` : "100%";
  }

  private set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.el.textContent = text;
  }
}

function bar(kind: "hp" | "mp"): string {
  return `<div id="self-${kind}" class="ui-bar"><div id="self-${kind}-fill" class="ui-bar-fill"></div><div id="self-${kind}-text" class="ui-bar-text"></div></div>`;
}

function label(status: NetStatus, playerCount: number): string {
  switch (status) {
    case "offline":
      return "オフライン（1人で動作中）";
    case "connecting":
      return "サーバーに接続中…";
    case "online":
      return `オンライン：${playerCount}人`;
    case "failed":
      return "サーバーにつながりません（1人で動作中。再読み込みで再接続）";
    case "replaced":
      return "別の画面で同じキャラが入ったため、切断しました";
    case "moving":
      return "移動しています…";
  }
}
