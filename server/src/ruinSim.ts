import {
  DUNGEON_LAYOUTS,
  PLAYER_RADIUS,
  closedRuinDoors,
  isRuinWalkable,
  roundNet,
  ruinSwitchAt,
  type CaveStatusMessage,
} from "@mmorpg/shared";
import { CaveSim } from "./caveSim.js";
import type { EnemySim } from "./enemies.js";
import type { PlayerSim } from "./playerSim.js";
import type { RoomSimOptions } from "./roomSim.js";

/** 起動している床の仕掛け1つぶん */
interface Trap {
  x: number;
  z: number;
}

/**
 * D2 湖底の遺跡の中の計算。洞窟と同じ仕組み（CaveSim）に、次のものを足す：
 * - 仕掛け扉：床のスイッチを踏むと、同じ番号の扉が開く（開いたら閉じない）。閉じた扉の中には誰も入れない
 * - 床の仕掛け：遺跡の番人が戦っているあいだ、決まった間隔で、狙える人の足元とまわりの床の仕掛けを起動する。
 *   少したつと作動して、上にいる人に当たる（起動した仕掛けは、番人が倒れても作動する）
 */
export class RuinSim extends CaveSim {
  /** 扉ごとの、開いているか */
  private readonly doors: boolean[];
  /** 起動している床の仕掛けと、作動するまでの残り時間（秒） */
  private traps: Trap[] = [];
  private trapLeft = 0;
  /** 仕掛けを起動した番人（作動したときのダメージに使う） */
  private trapOwner: EnemySim | null = null;
  /** 次に床の仕掛けを起動するまでの時間（秒）。番人が戦っていなければ null */
  private trapCooldown: number | null = null;

  constructor(options: RoomSimOptions = {}) {
    const doors = closedRuinDoors();
    super(options, DUNGEON_LAYOUTS.d2, (x, z) => isRuinWalkable(x, z, doors));
    this.doors = doors;
  }

  /** 扉ごとの、開いているか（テスト用に写しを返す） */
  doorStates(): boolean[] {
    return [...this.doors];
  }

  /** スイッチを踏んだら扉を開ける。そのあと、洞窟と同じく宝箱を見る */
  protected override afterPlayerStep(id: string, sim: PlayerSim): void {
    const i = ruinSwitchAt(sim.move.x, sim.move.z);
    if (i >= 0 && !this.doors[i]) {
      this.doors[i] = true;
      this.markAllStatus();
    }
    super.afterPlayerStep(id, sim);
  }

  override tick(deltaMs: number): void {
    super.tick(deltaMs);
    this.tickTraps(deltaMs / 1000);
  }

  /** 床の仕掛けを進める：起動しているものは作動させ、番人が戦っていれば、時間が来たら起動する */
  private tickTraps(dt: number): void {
    if (this.traps.length > 0) {
      this.trapLeft -= dt;
      if (this.trapLeft <= 0) this.fireTraps();
      return;
    }
    const owner = this.enemies.all().find((e) => e.def.traps && e.hp > 0);
    const t = owner?.def.traps;
    if (!owner || !t || !owner.targetId) {
      this.trapCooldown = null;
      return;
    }
    // 戦い始めてから、少し待って最初の仕掛けを起動する
    this.trapCooldown = (this.trapCooldown ?? t.everySec / 2) - dt;
    if (this.trapCooldown <= 0) this.armTraps(owner);
  }

  /** 番人のまわりで戦っている人の足元と、そのまわりに、床の仕掛けを起動する */
  private armTraps(owner: EnemySim): void {
    const t = owner.def.traps!;
    this.trapCooldown = t.everySec;
    const spots: Trap[] = [];
    for (const p of this.targets()) {
      if (p.hp > 0 && Math.hypot(p.x - owner.x, p.z - owner.z) <= owner.def.leashRange) spots.push({ x: p.x, z: p.z });
    }
    if (spots.length === 0) return;
    for (let i = 0; i < t.count; i++) {
      const base = spots[i % spots.length]!;
      const a = this.rng() * Math.PI * 2;
      const r = t.radius * 1.6 + this.rng() * t.radius * 2;
      const x = base.x + Math.sin(a) * r;
      const z = base.z + Math.cos(a) * r;
      if (this.walkable(x, z)) spots.push({ x, z });
    }
    this.traps = spots.map((s) => ({ x: roundNet(s.x), z: roundNet(s.z) }));
    this.trapLeft = t.delaySec;
    this.trapOwner = owner;
    this.markAllStatus();
  }

  /** 起動している床の仕掛けを作動させ、上にいる人に当てる（1人に1回だけ） */
  private fireTraps(): void {
    const owner = this.trapOwner;
    const t = owner?.def.traps;
    if (owner && t) {
      for (const p of this.targets()) {
        if (p.hp <= 0) continue;
        if (this.traps.some((s) => Math.hypot(p.x - s.x, p.z - s.z) <= t.radius + PLAYER_RADIUS)) this.combat.enemyHit(owner, p.id, t.power);
      }
    }
    this.traps = [];
    this.trapOwner = null;
    this.markAllStatus();
  }

  protected override statusExtra(): Partial<CaveStatusMessage> {
    return { doors: [...this.doors], traps: this.traps.flatMap((s) => [s.x, s.z]) };
  }
}
