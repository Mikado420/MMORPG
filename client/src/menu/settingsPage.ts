import { PLAYER_NAME_MAX, sanitizeName } from "@mmorpg/shared";
import { graphicsLevel, setGraphicsLevel, type GraphicsLevel } from "../graphics";
import { isAutoAim, isBigHitFx, isNightFx, setAutoAim, setBigHitFx, setNightFx, setSoundSettings, soundSettings } from "../settings";
import { audio } from "../audio/audio";
import { TransferSection } from "../transferSection";

const QUALITY_LABELS: readonly [GraphicsLevel, string][] = [
  ["low", "低"],
  ["mid", "中"],
  ["high", "高"],
];

/** 設定のタブ：名前の変更、遊び方の設定、画質（端末に保存。変えると画面を読み込み直す）、引き継ぎコード */
export class SettingsPage {
  /** 名前を変えたいとき呼ばれる（確かめ済みの名前が渡る） */
  onRename: (name: string) => void = () => {};
  /** 引き継ぎコードの部分（発行・再発行） */
  readonly transfer = new TransferSection();
  private nameText: HTMLSpanElement;
  private editBtn: HTMLButtonElement;
  private form: HTMLFormElement;
  private input: HTMLInputElement;
  private error: HTMLDivElement;

  constructor(page: HTMLElement) {
    page.classList.add("settings-page");
    page.innerHTML = `
      <section>
        <div class="menu-sec-title">名前</div>
        <div class="settings-name"><span class="settings-name-text"></span><button type="button" class="settings-edit">名前を変える</button></div>
        <form class="settings-rename" hidden>
          <input type="text" maxlength="${PLAYER_NAME_MAX}" enterkeyhint="done" autocomplete="off" />
          <div class="settings-buttons"><button type="submit">決定</button><button type="button" class="settings-cancel">やめる</button></div>
          <div class="settings-error"></div>
        </form>
        <div class="menu-sec-title">遊び方</div>
        <label class="settings-check"><input type="checkbox" class="s-autoaim" /><span>攻撃の自動追従（近くの敵へ自動で向く）</span></label>
        <label class="settings-check"><input type="checkbox" class="s-nightfx" /><span>夜の光の演出（重いときは切る）</span></label>
        <label class="settings-check"><input type="checkbox" class="s-bighit" /><span>大技が当たったときの、短い停止と画面の揺れ</span></label>
        <div class="menu-sec-title">音</div>
        <label class="settings-range"><span>全体の音量</span><input type="range" min="0" max="100" step="5" class="s-master" /><output class="o-master"></output></label>
        <label class="settings-range"><span>効果音の音量</span><input type="range" min="0" max="100" step="5" class="s-sfx" /><output class="o-sfx"></output></label>
        <label class="settings-check"><input type="checkbox" class="s-mute" /><span>音を消す</span></label>
        <div class="menu-sec-title">画質</div>
        <div class="settings-quality"></div>
      </section>
      <section class="settings-transfer"></section>`;
    const q = <T extends Element>(sel: string) => page.querySelector<T>(sel)!;
    this.nameText = q(".settings-name-text");
    this.editBtn = q(".settings-edit");
    this.form = q(".settings-rename");
    this.input = q(".settings-rename input");
    this.error = q(".settings-error");
    q(".settings-transfer").appendChild(this.transfer.el);

    const autoAim = q<HTMLInputElement>(".s-autoaim");
    autoAim.checked = isAutoAim();
    autoAim.addEventListener("change", () => setAutoAim(autoAim.checked));
    const nightFx = q<HTMLInputElement>(".s-nightfx");
    nightFx.checked = isNightFx();
    nightFx.addEventListener("change", () => setNightFx(nightFx.checked));
    const bigHit = q<HTMLInputElement>(".s-bighit");
    bigHit.checked = isBigHitFx();
    bigHit.addEventListener("change", () => setBigHitFx(bigHit.checked));
    this.setupSound(q);
    const quality = q<HTMLDivElement>(".settings-quality");
    for (const [level, label] of QUALITY_LABELS) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.classList.toggle("on", level === graphicsLevel());
      b.addEventListener("click", () => {
        if (level === graphicsLevel()) return;
        setGraphicsLevel(level);
        window.location.reload();
      });
      quality.appendChild(b);
    }

    this.editBtn.addEventListener("click", () => this.startEdit());
    q(".settings-cancel").addEventListener("click", () => this.endEdit());
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.submit();
    });
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.endEdit();
    });
    this.setName("", false);
  }

  /** 音量のつまみと「音を消す」（端末に保存） */
  private setupSound(q: <T extends Element>(sel: string) => T): void {
    const init = soundSettings();
    for (const key of ["master", "sfx"] as const) {
      const range = q<HTMLInputElement>(`.s-${key}`);
      const out = q<HTMLOutputElement>(`.o-${key}`);
      range.value = String(Math.round(init[key] * 100));
      out.textContent = `${range.value}%`;
      range.addEventListener("input", () => {
        out.textContent = `${range.value}%`;
        setSoundSettings({ [key]: Number(range.value) / 100 });
      });
      // つまみを離したときに、音の大きさが分かるよう1つ鳴らす
      range.addEventListener("change", () => audio.play("click", { vol: 1.5 }));
    }
    const mute = q<HTMLInputElement>(".s-mute");
    mute.checked = init.muted;
    mute.addEventListener("change", () => setSoundSettings({ muted: mute.checked }));
  }

  /** 自分の名前を出す。online でないときは名前を変えられない */
  setName(name: string, online: boolean): void {
    this.nameText.textContent = name || "（オフライン）";
    if (!online) this.endEdit();
    this.editBtn.hidden = !online || !this.form.hidden;
    this.transfer.setOnline(online);
  }

  private startEdit(): void {
    this.form.hidden = false;
    this.editBtn.hidden = true;
    this.error.textContent = "";
    this.input.value = this.nameText.textContent ?? "";
    this.input.focus();
    this.input.select();
  }

  private endEdit(): void {
    if (this.form.hidden) return;
    this.form.hidden = true;
    this.editBtn.hidden = false;
    this.input.blur();
  }

  private submit(): void {
    const name = sanitizeName(this.input.value);
    if (!name) {
      this.error.textContent = `1〜${PLAYER_NAME_MAX}文字で入力してください`;
      return;
    }
    this.onRename(name);
    this.nameText.textContent = name;
    this.endEdit();
  }
}
