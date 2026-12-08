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
  private expText: HTMLDivElement;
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

    const hp = document.createElement("div");
    hp.id = "self-hp";
    hp.innerHTML = `<div id="self-hp-fill"></div><div id="self-hp-text"></div>`;
    document.body.appendChild(hp);
    this.hpEl = hp;
    this.hpFill = hp.querySelector<HTMLDivElement>("#self-hp-fill")!;
    this.hpText = hp.querySelector<HTMLDivElement>("#self-hp-text")!;

    const mp = document.createElement("div");
    mp.id = "self-mp";
    mp.innerHTML = `<div id="self-mp-fill"></div><div id="self-mp-text"></div>`;
    document.body.appendChild(mp);
    this.mpFill = mp.querySelector<HTMLDivElement>("#self-mp-fill")!;
    this.mpText = mp.querySelector<HTMLDivElement>("#self-mp-text")!;

    const exp = document.createElement("div");
    exp.id = "self-exp";
    exp.innerHTML = `<div id="self-exp-fill"></div><div id="self-exp-text"></div>`;
    document.body.appendChild(exp);
    this.expFill = exp.querySelector<HTMLDivElement>("#self-exp-fill")!;
    this.expText = exp.querySelector<HTMLDivElement>("#self-exp-text")!;

    this.deathEl = document.createElement("div");
    this.deathEl.id = "death-screen";
    this.deathEl.hidden = true;
    document.body.appendChild(this.deathEl);

    this.poisonEl = document.createElement("div");
    this.poisonEl.id = "poison-badge";
    this.poisonEl.hidden = true;
    document.body.appendChild(this.poisonEl);

    this.marchEl = document.createElement("div");
    this.marchEl.id = "march-badge";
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
    const text = sec > 0 ? `毒 ${sec}秒（解毒薬で治る）` : "";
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
    const text = `HP ${hp} / ${maxHp}`;
    if (text === this.hpLabel) return;
    this.hpLabel = text;
    this.hpText.textContent = text;
    this.hpFill.style.width = `${(100 * Math.max(0, hp)) / maxHp}%`;
  }

  /** 自分の MP のバー */
  showMp(mp: number, maxMp: number): void {
    const now = Math.floor(mp);
    const text = `MP ${now} / ${maxMp}`;
    if (text === this.mpLabel) return;
    this.mpLabel = text;
    this.mpText.textContent = text;
    this.mpFill.style.width = `${(100 * Math.max(0, mp)) / maxMp}%`;
  }

  /** 自分の職業と、そのレベルと経験値のバー */
  showLevel(jobName: string, level: number, exp: number): void {
    const need = expToNext(level);
    const text = level >= MAX_LEVEL ? `${jobName} Lv ${level}（最大）` : `${jobName} Lv ${level}　EXP ${exp} / ${need}`;
    if (text === this.expLabel) return;
    this.expLabel = text;
    this.expText.textContent = text;
    this.expFill.style.width = need > 0 ? `${(100 * exp) / need}%` : "100%";
  }

  private set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.el.textContent = text;
  }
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
