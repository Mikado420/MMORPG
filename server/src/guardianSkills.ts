import {
  BIND_EVERY_SEC,
  BIND_FIRST_SEC,
  BIND_HIT_EVERY_SEC,
  BIND_POWER,
  BIND_SEC,
  ROAR_EVERY_SEC,
  ROAR_FIRST_SEC,
  ROAR_POWER,
  ROAR_WINDUP_SEC,
  STRUGGLE_MIN_INTERVAL,
  behindPillar,
  roundNet,
  struggleLeft,
} from "@mmorpg/shared";
import type { EnemySim } from "./enemyTypes.js";
import type { PlayerSim } from "./playerSim.js";

/** 守護獣の技が使う、部屋のもの */
export interface GuardianSkillHost {
  players: () => ReadonlyMap<string, PlayerSim>;
  rng: () => number;
  /** 守護獣の攻撃が当たった（power は攻撃力の倍率） */
  hit: (g: EnemySim, id: string, power: number) => void;
  /** 戦いの様子が変わった（全員に送り直す） */
  changed: () => void;
}

/**
 * 守護獣の特別な技（server だけ）：
 * - 蔦の拘束（段階2から）：決まった間隔で、生きている1人をその場に縛る（MoveState の holdLeft）。
 *   縛られた人は少しずつ締め付けられ、振りほどく（struggle）たびに早くほどける。何もしなくても BIND_SEC 秒でほどける
 * - 森の咆哮（段階3から）：角が光ってから ROAR_WINDUP_SEC 秒後に、守護獣から見て柱の陰にいない全員に大ダメージ
 */
export class GuardianSkills {
  private bindTimer = BIND_FIRST_SEC;
  private roarTimer = ROAR_FIRST_SEC;
  /** 咆哮までの残り（秒）。0 なら角は光っていない */
  private roarLeft = 0;
  private roars = 0;
  private elapsed = 0;
  private struggledAt = new Map<string, number>();
  private squeeze = new Map<string, number>();
  private bound = "";

  constructor(private host: GuardianSkillHost) {}

  /** 段階が変わった。上がったときは、その段階の技の最初の時間を決め直す */
  phaseChanged(phase: 1 | 2 | 3): void {
    if (phase === 2) this.bindTimer = BIND_FIRST_SEC;
    if (phase === 3) this.roarTimer = ROAR_FIRST_SEC;
    if (phase === 1) {
      this.bindTimer = BIND_FIRST_SEC;
      this.roarTimer = ROAR_FIRST_SEC;
    }
  }

  /**
   * 戦っているあいだ毎回呼ぶ。canStart は咆哮を始めてよいか（守護獣が攻撃の合間にいる）。
   * 角が光っている（咆哮の構え）あいだは true
   */
  tick(g: EnemySim, dt: number, phase: 1 | 2 | 3, canStart: boolean): boolean {
    this.elapsed += dt;
    this.tickBound(g, dt);
    if (phase >= 3) this.tickRoar(g, dt, canStart);
    if (phase >= 2 && this.roarLeft <= 0) this.tickBind(dt, phase);
    this.checkBound();
    return this.roarLeft > 0;
  }

  /** 戦いが止まった（守護獣が倒れた・誰もいなくなった）：角の光と拘束を消す */
  stop(): void {
    if (this.roarLeft > 0) {
      this.roarLeft = 0;
      this.host.changed();
    }
    for (const p of this.host.players().values()) p.move.holdLeft = 0;
    this.checkBound();
  }

  /** 振りほどく（拘束されていなければ何もしない。押しすぎの分は数えない） */
  struggle(id: string): void {
    const p = this.host.players().get(id);
    if (!p || p.hp <= 0 || p.move.holdLeft <= 0) return;
    const last = this.struggledAt.get(id);
    if (last !== undefined && this.elapsed - last < STRUGGLE_MIN_INTERVAL) return;
    this.struggledAt.set(id, this.elapsed);
    p.move.holdLeft = struggleLeft(p.move.holdLeft);
    this.checkBound();
  }

  /** 様子のメッセージに入れるもの */
  status(): { roar: number; roars: number; bound: string[] } {
    return { roar: roundNet(this.roarLeft), roars: this.roars, bound: this.boundIds() };
  }

  private boundIds(): string[] {
    const ids: string[] = [];
    for (const [id, p] of this.host.players()) if (p.hp > 0 && p.move.holdLeft > 0) ids.push(id);
    return ids;
  }

  /** 縛られている人を締め付ける。倒れた人はほどく */
  private tickBound(g: EnemySim, dt: number): void {
    for (const [id, p] of this.host.players()) {
      if (p.hp <= 0) p.move.holdLeft = 0;
      if (p.move.holdLeft <= 0) {
        this.squeeze.delete(id);
        continue;
      }
      p.move.holdLeft = Math.max(0, p.move.holdLeft - dt);
      const acc = (this.squeeze.get(id) ?? 0) + dt;
      if (acc >= BIND_HIT_EVERY_SEC) {
        this.host.hit(g, id, BIND_POWER);
        this.squeeze.set(id, acc - BIND_HIT_EVERY_SEC);
      } else this.squeeze.set(id, acc);
    }
  }

  /** 時間が来たら、生きていて縛られていない1人を縛る（段階3では、咆哮の直前には縛らない） */
  private tickBind(dt: number, phase: 1 | 2 | 3): void {
    this.bindTimer -= dt;
    if (this.bindTimer > 0) return;
    if (phase >= 3 && this.roarTimer < BIND_SEC + 1) return;
    const free = [...this.host.players().values()].filter((p) => p.hp > 0 && p.move.holdLeft <= 0);
    if (free.length === 0) return;
    const p = free[Math.floor(this.host.rng() * free.length)]!;
    p.move.holdLeft = BIND_SEC;
    p.move.dodgeTimeLeft = 0;
    this.bindTimer = BIND_EVERY_SEC;
  }

  /** 咆哮：時間が来たら角を光らせ、ROAR_WINDUP_SEC 秒後に、柱の陰にいない人に当てる */
  private tickRoar(g: EnemySim, dt: number, canStart: boolean): void {
    if (this.roarLeft > 0) {
      this.roarLeft -= dt;
      if (this.roarLeft > 0) return;
      this.roarLeft = 0;
      this.roars++;
      for (const [id, p] of this.host.players()) {
        if (p.hp <= 0 || behindPillar(g.x, g.z, p.move.x, p.move.z)) continue;
        this.host.hit(g, id, ROAR_POWER);
      }
      this.host.changed();
      return;
    }
    this.roarTimer -= dt;
    if (this.roarTimer > 0 || !canStart) return;
    this.roarLeft = ROAR_WINDUP_SEC;
    this.roarTimer = ROAR_EVERY_SEC;
    this.host.changed();
  }

  /** 縛られている人が変わったら、全員に送り直す */
  private checkBound(): void {
    const now = this.boundIds().join(",");
    if (now === this.bound) return;
    this.bound = now;
    this.host.changed();
  }
}
