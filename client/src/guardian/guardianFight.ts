import "./guardian.css";
import type { Scene } from "@babylonjs/core/scene";
import { BIND_SEC, type GuardianStatus, type WorldStateView } from "@mmorpg/shared";
import type { Network } from "../net/network";
import type { Notices } from "../notices";
import { createGuardianArena } from "./guardianArena";
import { GuardianFx } from "./guardianFx";

/** 段階が上がったときの知らせ */
const PHASE_TEXT: Record<2 | 3, string> = {
  2: "守護神のまわりで蔦がうごめきはじめた！（蔦に捕まったら連打で振りほどく）",
  3: "守護神の角が光を帯びた！ 角が光ったら柱の陰へ隠れよう",
};

/**
 * 大樹の守護神の戦いの場（D4）の画面：広場の柱と小物、技の知らせ、蔦の拘束を振りほどくボタン。
 * 振りほどくのは、PC はスペースの連打、スマホは画面の真ん中に出る「振りほどく」ボタンの連打（どちらも server に送るだけ）
 */
export class GuardianFight {
  private fx: GuardianFx;
  private status: GuardianStatus | null = null;
  private roarLeft = 0;
  private world: WorldStateView | null = null;
  private selfId = "";
  private net: Network | null = null;
  private notices: Notices | null = null;
  private button: HTMLButtonElement;
  private meter: HTMLSpanElement;
  private touch = window.matchMedia("(pointer: coarse)").matches;
  /** 自分が縛られているか（届いた様子の bound に自分がいる） */
  private bound = false;

  constructor(scene: Scene, quality: number) {
    createGuardianArena(scene, quality);
    this.fx = new GuardianFx(scene);
    this.button = document.createElement("button");
    this.button.id = "struggle-button";
    this.button.textContent = this.touch ? "振りほどく！" : "スペース連打で振りほどく！";
    this.meter = document.createElement("span");
    this.meter.className = "meter";
    this.button.appendChild(this.meter);
    document.body.appendChild(this.button);
    this.button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.struggle();
    });
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && this.bound) this.struggle();
    });
  }

  attach(net: Network, notices: Notices): void {
    this.net = net;
    this.notices = notices;
  }

  private struggle(): void {
    if (!this.bound) return;
    this.net?.struggle();
    this.button.classList.add("pressed");
    setTimeout(() => this.button.classList.remove("pressed"), 80);
  }

  /** 届いた戦いの様子 */
  setStatus(s: GuardianStatus | undefined): void {
    if (!s) return;
    const prev = this.status;
    if (prev && s.phase > prev.phase && (s.phase === 2 || s.phase === 3)) this.notices?.show(PHASE_TEXT[s.phase], true);
    if (s.roar > 0 && (!prev || prev.roar <= 0)) this.notices?.show("守護神の角が光った！ 柱の陰に隠れろ！", true);
    if (prev && s.roars > prev.roars) {
      this.fx.roared(this.guardian());
      this.notices?.show("森の咆哮！");
    }
    this.roarLeft = s.roar;
    const bound = s.bound.includes(this.selfId);
    if (bound && !this.bound) this.notices?.show("蔦に絡めとられた！ 連打で振りほどけ！", true);
    this.bound = bound;
    this.button.classList.toggle("show", bound);
    this.status = s;
  }

  setTraps(traps: readonly number[]): void {
    this.fx.setTraps(traps);
  }

  onWorld(state: WorldStateView, selfId: string): void {
    this.world = state;
    this.selfId = selfId;
  }

  private guardian() {
    return this.world?.enemies.find((e) => e.kind === "forest_guardian") ?? null;
  }

  update(dt: number, player: { x: number; z: number }): void {
    this.roarLeft = Math.max(0, this.roarLeft - dt);
    const bound: Array<{ x: number; z: number }> = [];
    for (const id of this.status?.bound ?? []) {
      if (id === this.selfId) bound.push({ x: player.x, z: player.z });
      else {
        const p = this.world?.players.get(id);
        if (p) bound.push({ x: p.x, z: p.z });
      }
    }
    // 自分の拘束の残り（届いた状態の holdLeft）をボタンの帯で見せる
    const hold = this.world?.players.get(this.selfId)?.holdLeft ?? 0;
    this.meter.style.width = `${Math.round(Math.min(1, hold / BIND_SEC) * 100)}%`;
    this.fx.update(dt, this.guardian(), this.status, this.roarLeft, bound);
  }
}
