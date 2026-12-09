import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { COMBAT_UI } from "./sceneConfig";

/** 画面に浮かべる HP のバー1本（上に名前を出せる） */
interface Bar {
  el: HTMLDivElement;
  fill: HTMLDivElement;
  label: HTMLDivElement;
  /** 最後に使ったフレーム（使われなくなったら消す） */
  frame: number;
}

/**
 * 浮かぶ文字の種類（CSS のクラス名）
 * - mine：自分が与えたダメージ　- other：ほかの人が与えたダメージ　- taken：受けたダメージ
 * - exp：入った経験値　- levelup：レベルアップ　- skill：スキルで当てたダメージ　- skillBig：大技で当てたダメージ
 */
export type FloatKind = "mine" | "other" | "taken" | "exp" | "levelup" | "heal" | "poison" | "crit" | "evade" | "skill" | "skillBig";

/** 画面に浮かべる文字（ダメージの数字など）1つ */
interface FloatText {
  el: HTMLDivElement;
  pos: Vector3;
  age: number;
  /** 画面上の横の動き（px。はじけるように左右へ飛ぶ）と、大きさの倍率 */
  drift: number;
  size: number;
}

/**
 * 3D の位置に合わせて画面に重ねる表示（敵の HP のバーと名前、ダメージの数字、経験値など）。
 * 文字は HTML で描き、Babylon の GUI ライブラリは使わない（軽くするため）
 */
export class CombatOverlay {
  private root: HTMLDivElement;
  private bars = new Map<string, Bar>();
  private numbers: FloatText[] = [];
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
  toScreen(pos: Vector3): { x: number; y: number } | null {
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

  /** 敵の頭の上に HP のバーと名前を出す（毎フレーム、出したい敵の数だけ呼ぶ） */
  showBar(id: string, pos: Vector3, hp: number, maxHp: number, name = ""): void {
    const p = this.toScreen(pos);
    let bar = this.bars.get(id);
    if (!bar) {
      const el = document.createElement("div");
      el.className = "enemy-hp";
      const fill = document.createElement("div");
      fill.className = "enemy-hp-fill";
      const label = document.createElement("div");
      label.className = "enemy-name";
      label.textContent = name;
      el.append(fill, label);
      this.root.appendChild(el);
      bar = { el, fill, label, frame: 0 };
      this.bars.set(id, bar);
    }
    bar.frame = this.frame;
    if (bar.label.textContent !== name) bar.label.textContent = name;
    if (!p) {
      bar.el.style.display = "none";
      return;
    }
    bar.el.style.display = "";
    bar.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
    bar.fill.style.width = `${(100 * Math.max(0, hp)) / maxHp}%`;
  }

  /** 浮かぶ文字（ダメージの数字など）を出す。kind で色を変える */
  addFloat(pos: Vector3, text: string, kind: FloatKind, big = false): void {
    const el = document.createElement("div");
    el.className = `damage-number ${kind}`;
    el.textContent = text;
    this.root.appendChild(el);
    // 数字が重ならないよう、少し左右にずらす
    const jitter = new Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6);
    const side = Math.random() < 0.5 ? -1 : 1;
    const size = big ? COMBAT_UI.damageBigScale : 1;
    this.numbers.push({ el, pos: pos.add(jitter), age: 0, drift: side * COMBAT_UI.damageNumberDrift * (0.5 + Math.random() * 0.5), size });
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
      const t = n.age / (n.el.classList.contains("levelup") ? COMBAT_UI.levelUpSec : COMBAT_UI.damageNumberSec);
      if (t >= 1) {
        n.el.remove();
        return false;
      }
      const p = this.toScreen(n.pos);
      if (!p) {
        n.el.style.display = "none";
        return true;
      }
      // はじけるように大きく出て（一瞬ふくらみすぎてから落ち着く）、横へ飛びながら上がり、消えていく
      const rise = COMBAT_UI.damageNumberRise * Math.sqrt(t) - COMBAT_UI.damageNumberPop * Math.sin(Math.min(1, t / 0.3) * Math.PI);
      const sideX = n.drift * Math.sqrt(Math.min(1, t / 0.5));
      const pop = t < 0.1 ? 0.6 + (t / 0.1) * 0.9 : t < 0.25 ? 1.5 - ((t - 0.1) / 0.15) * 0.5 : 1;
      const scale = pop * n.size;
      n.el.style.display = "";
      n.el.style.opacity = String(t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4);
      n.el.style.transform = `translate(${p.x + sideX}px, ${p.y - rise}px) translate(-50%, -50%) scale(${scale})`;
      return true;
    });
  }
}
