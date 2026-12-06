import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { COMBAT_UI } from "./sceneConfig";

/** 画面に浮かべる HP のバー1本 */
interface Bar {
  el: HTMLDivElement;
  fill: HTMLDivElement;
  /** 最後に使ったフレーム（使われなくなったら消す） */
  frame: number;
}

/** 画面に浮かべるダメージの数字1つ */
interface DamageNumber {
  el: HTMLDivElement;
  pos: Vector3;
  age: number;
}

/**
 * 3D の位置に合わせて画面に重ねる表示（敵の HP のバーと、ダメージの数字）。
 * 文字は HTML で描き、Babylon の GUI ライブラリは使わない（軽くするため）
 */
export class CombatOverlay {
  private root: HTMLDivElement;
  private bars = new Map<string, Bar>();
  private numbers: DamageNumber[] = [];
  private frame = 0;
  private tmp = new Vector3();
  private transform = Matrix.Identity();

  constructor(private scene: Scene) {
    this.root = document.createElement("div");
    this.root.id = "combat-overlay";
    document.body.appendChild(this.root);
  }

  /** フレームの最初に呼ぶ（カメラの行列を最新にする） */
  begin(): void {
    this.frame++;
    this.transform = this.scene.getTransformMatrix();
  }

  /**
   * 3D の位置を画面の位置（CSS の px）に直す。カメラの後ろなら null
   */
  private toScreen(pos: Vector3): { x: number; y: number } | null {
    const engine = this.scene.getEngine();
    const w = engine.getRenderWidth();
    const h = engine.getRenderHeight();
    const camera = this.scene.activeCamera;
    if (!camera) return null;
    Vector3.ProjectToRef(pos, Matrix.IdentityReadOnly, this.transform, camera.viewport.toGlobal(w, h), this.tmp);
    if (this.tmp.z < 0 || this.tmp.z > 1) return null;
    const canvas = engine.getRenderingCanvas();
    const scale = canvas ? canvas.clientWidth / w : 1;
    return { x: this.tmp.x * scale, y: this.tmp.y * scale };
  }

  /** 敵の頭の上に HP のバーを出す（毎フレーム、出したい敵の数だけ呼ぶ） */
  showBar(id: string, pos: Vector3, hp: number, maxHp: number): void {
    const p = this.toScreen(pos);
    let bar = this.bars.get(id);
    if (!bar) {
      const el = document.createElement("div");
      el.className = "enemy-hp";
      const fill = document.createElement("div");
      fill.className = "enemy-hp-fill";
      el.appendChild(fill);
      this.root.appendChild(el);
      bar = { el, fill, frame: 0 };
      this.bars.set(id, bar);
    }
    bar.frame = this.frame;
    if (!p) {
      bar.el.style.display = "none";
      return;
    }
    bar.el.style.display = "";
    bar.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    bar.fill.style.width = `${(100 * Math.max(0, hp)) / maxHp}%`;
  }

  /** ダメージの数字を出す。mine が true なら自分の攻撃（色を変える） */
  addDamage(pos: Vector3, damage: number, mine: boolean): void {
    const el = document.createElement("div");
    el.className = mine ? "damage-number mine" : "damage-number";
    el.textContent = String(damage);
    this.root.appendChild(el);
    // 数字が重ならないよう、少し左右にずらす
    const jitter = new Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6);
    this.numbers.push({ el, pos: pos.add(jitter), age: 0 });
  }

  /** フレームの最後に呼ぶ（数字を動かし、使われなくなったバーを消す） */
  end(dt: number): void {
    for (const [id, bar] of this.bars) {
      if (bar.frame !== this.frame) {
        bar.el.remove();
        this.bars.delete(id);
      }
    }
    this.numbers = this.numbers.filter((n) => {
      n.age += dt;
      const t = n.age / COMBAT_UI.damageNumberSec;
      if (t >= 1) {
        n.el.remove();
        return false;
      }
      const p = this.toScreen(n.pos);
      if (!p) {
        n.el.style.display = "none";
        return true;
      }
      // はじめは大きく、上へ動きながら消えていく
      const rise = COMBAT_UI.damageNumberRise * Math.sqrt(t);
      const scale = t < 0.15 ? 1.4 - (t / 0.15) * 0.4 : 1;
      n.el.style.display = "";
      n.el.style.opacity = String(t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4);
      n.el.style.transform = `translate(${p.x}px, ${p.y - rise}px) translate(-50%, -50%) scale(${scale})`;
      return true;
    });
  }
}
