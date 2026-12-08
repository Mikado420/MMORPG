import { CHARGE_MAX_STAGE, CHARGE_STAGE_SEC } from "@mmorpg/shared";
/** スキルの枠 1〜4 を使うキー */
const SKILL_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4"];

/** キーボード・マウス・画面ボタンの入力をまとめて持つ */
export class InputState {
  private keys = new Set<string>();
  /** 画面ボタンからの入力（-1〜1） */
  touchForward = 0;
  touchRight = 0;
  private dodgeQueued = false;
  /** 攻撃ボタン（左クリック・画面の攻撃ボタン）を押している間 true */
  attackHeld = false;
  /** 押してすぐ離しても1回は攻撃するよう、押したことを覚えておく */
  private attackQueued = false;
  /** 押されたスキルの枠の番号（1〜4）。なければ 0 */
  private skillQueued = 0;
  /** カメラ回転の未処理ぶん（px） */
  private dragX = 0;
  private dragY = 0;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", (e) => {
      // 名前の入力欄などで文字を打っているときは、キャラを動かさない
      if (isTyping(e)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) this.dodgeQueued = true;
      }
      // 1〜4 キーで、その番号の枠のスキルを使う
      const slot = SKILL_KEYS.indexOf(e.code);
      if (!e.repeat && slot >= 0) this.pressSkill(slot + 1);
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      const slot = SKILL_KEYS.indexOf(e.code);
      if (slot >= 0) this.releaseSkill(slot + 1);
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.attackHeld = false;
    });

    // マウス：左クリックで通常攻撃（押し続けると続けて攻撃）。
    // 同時に視点固定（ポインターロック）する。固定中はマウスを動かすだけでカメラが回る
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      this.pressAttack();
      if (!document.pointerLockElement) void canvas.requestPointerLock?.();
    });
    window.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) this.releaseAttack();
    });
    canvas.addEventListener("pointermove", (e) => {
      const locked = document.pointerLockElement === canvas;
      // ロック中、または指・ペンのドラッグでカメラを回す
      if (locked || (e.buttons & 2) !== 0) {
        this.dragX += e.movementX;
        this.dragY += e.movementY;
      }
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  get forward(): number {
    const k = (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    return clamp(k + this.touchForward);
  }

  get right(): number {
    const k = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    return clamp(k + this.touchRight);
  }

  /** 回避が押されたか（読むと消える） */
  consumeDodge(): boolean {
    const d = this.dodgeQueued;
    this.dodgeQueued = false;
    return d;
  }

  queueDodge(): void {
    this.dodgeQueued = true;
  }

  /** 溜めて使うスキルが入っている枠の番号（1〜4。毎フレーム画面のボタンが知らせる） */
  chargeSlots = new Set<number>();
  /** 溜めている枠の番号と、溜め始めた時刻（ms） */
  private charging = 0;
  private chargeStart = 0;
  private skillCharge = 0;

  /** スキルのキー・ボタンを押した。溜めるスキルは、離したときに使う */
  pressSkill(slot: number): void {
    if (this.chargeSlots.has(slot)) {
      this.charging = slot;
      this.chargeStart = performance.now();
    } else this.skillQueued = slot;
  }

  /** スキルのキー・ボタンを離した（溜めていたら、溜めた段階で使う） */
  releaseSkill(slot: number): void {
    if (this.charging !== slot) return;
    this.skillCharge = this.chargeStage();
    this.skillQueued = slot;
    this.charging = 0;
  }

  /** 溜めている段階（0〜CHARGE_MAX_STAGE）。溜めていないときは -1 */
  chargeStage(): number {
    if (this.charging === 0) return -1;
    return Math.min(CHARGE_MAX_STAGE, Math.floor((performance.now() - this.chargeStart) / 1000 / CHARGE_STAGE_SEC));
  }

  /** 溜めている枠の番号（なければ 0） */
  get chargingSlot(): number {
    return this.charging;
  }

  /** 使うスキルの溜めた段階（読むと消える） */
  consumeCharge(): number {
    const c = this.skillCharge;
    this.skillCharge = 0;
    return c;
  }

  /** 押されたスキルの枠の番号（1〜4。なければ 0。読むと消える） */
  consumeSkill(): number {
    const s = this.skillQueued;
    this.skillQueued = 0;
    return s;
  }

  /** 攻撃ボタンを押した */
  pressAttack(): void {
    this.attackHeld = true;
    this.attackQueued = true;
  }

  /** 攻撃ボタンを離した */
  releaseAttack(): void {
    this.attackHeld = false;
  }

  /** 攻撃したいか（押している間、または前回から一度でも押されたら true。読むと押された記録は消える） */
  consumeAttack(): boolean {
    const a = this.attackQueued || this.attackHeld;
    this.attackQueued = false;
    return a;
  }

  /** スワイプなどでカメラ回転ぶん（px）を足す */
  addDrag(x: number, y: number): void {
    this.dragX += x;
    this.dragY += y;
  }

  /** カメラ回転ぶんを取り出す（読むと消える） */
  consumeDrag(): { x: number; y: number } {
    const r = { x: this.dragX, y: this.dragY };
    this.dragX = 0;
    this.dragY = 0;
    return r;
  }
}

/** 文字の入力欄に打っている最中のキーか */
export function isTyping(e: KeyboardEvent): boolean {
  const t = e.target;
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
}

function clamp(v: number): number {
  return Math.max(-1, Math.min(1, v));
}
