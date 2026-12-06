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
  /** 押されたスキルの番号（1・2）。なければ 0 */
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
      if (!e.repeat && e.code === "Digit1") this.skillQueued = 1;
      if (!e.repeat && e.code === "Digit2") this.skillQueued = 2;
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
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

  /** スキルを使いたい（キー・画面のボタン） */
  queueSkill(skill: 1 | 2): void {
    this.skillQueued = skill;
  }

  /** 押されたスキルの番号（1・2。なければ 0。読むと消える） */
  consumeSkill(): 0 | 1 | 2 {
    const s = this.skillQueued as 0 | 1 | 2;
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
