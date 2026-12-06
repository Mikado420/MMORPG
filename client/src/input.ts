/** キーボード・マウス・画面ボタンの入力をまとめて持つ */
export class InputState {
  private keys = new Set<string>();
  /** 画面ボタンからの入力（-1〜1） */
  touchForward = 0;
  touchRight = 0;
  private dodgeQueued = false;
  /** カメラ回転の未処理ぶん（px） */
  private dragX = 0;
  private dragY = 0;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) this.dodgeQueued = true;
      }
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());

    // マウス：クリックで視点固定（ポインターロック）。固定中は動かすだけで回る
    canvas.addEventListener("click", () => {
      if (!document.pointerLockElement) void canvas.requestPointerLock?.();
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

function clamp(v: number): number {
  return Math.max(-1, Math.min(1, v));
}
