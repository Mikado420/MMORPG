import {
  DUNGEON_LAYOUTS,
  GUARDIAN_MOVES,
  GUARDIAN_ROOTS,
  GUARDIAN_SUMMON,
  PLAYER_RADIUS,
  guardianPhase,
  guardianScale,
  isGuardianWalkable,
  type CaveStatusMessage,
  type EnemyDef,
  type GuardianMove,
  type GuardianStatus,
} from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import type { EnemySim } from "./enemyTypes.js";
import type { FloorTraps } from "./floorTraps.js";
import { GuardianSkills } from "./guardianSkills.js";
import type { RoomSimOptions } from "./roomSim.js";

/** 攻撃のあいだ（構え・突進・すき）か */
const attacking = (e: EnemySim) => e.state === "windup" || e.state === "dash" || e.state === "recover";

/**
 * D4 大ボス「大樹の守護神」の戦いの場の中の計算。洞窟と同じ仕組み（CaveSim）に、守護神の技を足す：
 * - HP に応じた3段階。攻撃のたびに、相手との間合いで「突進・角の薙ぎ払い・踏みつけ」を選ぶ（技の決まりに入れ替える）
 * - 段階2から：森の精霊を呼ぶ（手下を呼ぶ仕組み）・蔦の拘束（guardianSkills.ts）
 * - 段階3から：根の範囲攻撃（床の仕掛けの仕組み）・森の咆哮（guardianSkills.ts。柱の陰にいない人に大ダメージ）
 * 強さは人数に合わせて変わる（guardianScale）。倒した記録・宝箱・帰り道は CaveSim のまま
 */
export class GuardianSim extends CaveSim {
  private readonly roots: FloorTraps;
  readonly skills: GuardianSkills;
  private phase: 1 | 2 | 3 = 1;
  private move: GuardianMove = "charge";
  /** テスト用：true なら守護神は動かず、ふつうの技を出さない（蔦の拘束・咆哮だけを見る） */
  passive = false;
  /** 次の攻撃の技を選び直すか（攻撃を出し終えたら選び直す） */
  private needPick = true;

  constructor(options: RoomSimOptions = {}) {
    super(options, DUNGEON_LAYOUTS.d4, isGuardianWalkable);
    this.roots = this.createFloorTraps();
    this.skills = new GuardianSkills({
      players: () => this.players,
      rng: () => this.rng(),
      hit: (g, id, power) => this.combat.enemyHit(g, id, power),
      changed: () => this.markAllStatus(),
    });
  }

  protected override scaleFor(players: number): { hp: number; attack: number } {
    return guardianScale(players);
  }

  /** 守護神（倒れていても返す） */
  guardian(): EnemySim | undefined {
    return this.enemies.all().find((e) => e.kind === "forest_guardian");
  }

  /** 今の段階と、次に出す技 */
  get fight(): { phase: 1 | 2 | 3; move: GuardianMove } {
    return { phase: this.phase, move: this.move };
  }

  override struggle(id: string): void {
    this.skills.struggle(id);
  }

  override tick(deltaMs: number): void {
    const dt = deltaMs / 1000;
    const g = this.guardian();
    if (g && g.hp > 0 && !this.cleared) this.steer(g, dt);
    super.tick(deltaMs);
    this.roots.tick(dt);
    if (this.cleared) {
      this.enemies.dismissSummons();
      this.skills.stop();
    }
  }

  /** 守護神の考え（敵のふつうの動きの前に呼ぶ）：段階・狙う相手・技・蔦の拘束・森の咆哮 */
  private steer(g: EnemySim, dt: number): void {
    const phase = guardianPhase(g.hp, g.stats.maxHp);
    if (phase !== this.phase) {
      this.skills.phaseChanged(phase);
      this.phase = phase;
      this.markAllStatus();
    }
    const fighting = g.state === "chase" || attacking(g);
    if (!fighting) {
      // 誰もいなくなって戻る・眠っているあいだは、技を止め、森の精霊も消す
      this.skills.stop();
      this.enemies.dismissSummons();
      this.needPick = true;
      return;
    }
    this.retarget(g);
    const roaring = this.skills.tick(g, dt, phase, g.state === "chase");
    if (roaring) {
      // 角が光っているあいだは、その場で構えたまま動かない
      g.def = { ...this.defFor(this.move, phase), chaseSpeed: 0, attackRange: -100 };
      this.needPick = true;
      return;
    }
    if (attacking(g)) {
      this.needPick = true;
      return;
    }
    if (!this.needPick) return;
    this.needPick = false;
    const move = this.pickMove(g);
    g.def = this.defFor(move, phase);
    if (move !== this.move) {
      this.move = move;
      this.markAllStatus();
    }
  }

  /** 狙っている人が倒れた・いなくなったら、いちばん近い生きている人に狙いを移す（そのまま戻って HP が満ちないように） */
  private retarget(g: EnemySim): void {
    const cur = g.targetId ? this.players.get(g.targetId) : undefined;
    if (cur && cur.hp > 0) return;
    let best: string | null = null;
    let bestD = Infinity;
    for (const [id, p] of this.players) {
      if (p.hp <= 0) continue;
      const d = Math.hypot(p.move.x - g.x, p.move.z - g.z);
      if (d < bestD) {
        best = id;
        bestD = d;
      }
    }
    if (best) g.targetId = best;
  }

  /** 間合いで技を選ぶ：遠ければ突進。近ければ、まわりに2人以上いれば踏みつけ、ほかは薙ぎ払い・踏みつけ・ときどき突進 */
  private pickMove(g: EnemySim): GuardianMove {
    const t = g.targetId ? this.players.get(g.targetId) : undefined;
    if (!t) return "charge";
    const gap = Math.hypot(t.move.x - g.x, t.move.z - g.z) - g.radius - PLAYER_RADIUS;
    if (gap > 5) return "charge";
    const stomp = GUARDIAN_MOVES.stomp.slam!.radius;
    let near = 0;
    for (const p of this.players.values()) if (p.hp > 0 && Math.hypot(p.move.x - g.x, p.move.z - g.z) <= stomp) near++;
    if (near >= 2) return "stomp";
    const r = this.rng();
    return r < 0.5 ? "sweep" : r < 0.85 ? "stomp" : "charge";
  }

  /** その技・段階の、守護神の動きの決まり（段階2から森の精霊を呼び、段階3から根の範囲攻撃を使う） */
  private defFor(move: GuardianMove, phase: 1 | 2 | 3): EnemyDef {
    const g = this.guardian()!;
    return {
      ...g.baseDef,
      ...GUARDIAN_MOVES[move],
      ...(this.passive ? { chaseSpeed: 0, attackRange: -100 } : {}),
      summon: phase >= 2 ? GUARDIAN_SUMMON : undefined,
      traps: phase >= 3 ? GUARDIAN_ROOTS : undefined,
    };
  }

  /** 今の戦いの様子（様子のメッセージに入れるもの） */
  peekGuardianStatus(): GuardianStatus {
    return { phase: this.phase, move: this.move, ...this.skills.status() };
  }

  protected override statusExtra(): Partial<CaveStatusMessage> {
    return { traps: this.roots.positions(), guardian: this.peekGuardianStatus() };
  }
}
