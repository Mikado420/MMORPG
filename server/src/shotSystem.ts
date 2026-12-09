import {
  SHOT_DEFS,
  advanceShot,
  inBlast,
  launchShot,
  type Element,
  type ShotKind,
  type ShotState,
  type WalkableFn,
} from "@mmorpg/shared";
import type { Enemies, EnemySim } from "./enemies.js";
import type { PlayerSim } from "./playerSim.js";

/** 飛んでいる魔法の弾（魔道士が撃ったもの） */
interface LiveShot {
  /** 撃った人の id */
  owner: string;
  kind: ShotKind;
  state: ShotState;
  /** 威力の倍率（スキルレベル・通常攻撃と同じ名前のスキルで上がる） */
  scale: number;
}

/** 弾が敵に当たった：撃った人・当てる敵・威力の倍率・属性・魔法か・範囲か */
export type ShotHit = (owner: string, sim: PlayerSim, enemy: EnemySim, power: number, element: Element, magic: boolean, area: boolean, kind: ShotKind) => void;

/** 飛んでいる魔法の弾（魔力弾・火球・水槍など）の発射と、飛ばして当てるところ */
export class ShotSystem {
  private shots: LiveShot[] = [];

  constructor(
    private enemies: Enemies,
    private players: ReadonlyMap<string, PlayerSim>,
    private walkable: WalkableFn,
    private onHit: ShotHit,
  ) {}

  /** 魔法の弾を、向いている方へ撃ち出す（飛ばすのは tick） */
  launch(id: string, sim: PlayerSim, kind: ShotKind, scale: number): void {
    const { x, z, facing } = sim.move;
    this.shots.push({ owner: id, kind, scale, state: launchShot(x, z, facing, SHOT_DEFS[kind].range * (1 + sim.progress.passive("eagle"))) });
  }

  /**
   * 飛んでいる弾を進める（tick ごとに呼ぶ）。魔力弾は、最初に触れた敵1体に当たって消える。
   * 火球は、最初に触れた敵・壁・飛びきった所で爆発し、爆発に届く敵すべてにダメージを与える。
   * 撃った人が部屋を出ていたら、弾は消える
   */
  tick(dt: number): void {
    if (this.shots.length === 0) return;
    const alive = [...this.enemies.alive()];
    const rest: LiveShot[] = [];
    // 爆発は、姿を消している敵（インプ）にも届く
    const blastTargets = [...this.enemies.alive(true)];
    for (const shot of this.shots) {
      const sim = this.players.get(shot.owner);
      if (!sim) continue;
      const def = SHOT_DEFS[shot.kind];
      const end = advanceShot(shot.state, def.speed * dt, def.radius, alive.filter((e) => e.hp > 0), this.walkable);
      if (!end) {
        rest.push(shot);
        continue;
      }
      if (def.blast > 0) {
        for (const enemy of inBlast(end.x, end.z, def.blast, blastTargets)) {
          if (enemy.hp > 0) this.onHit(shot.owner, sim, enemy, def.power * shot.scale, def.element, def.magic, true, shot.kind);
        }
      } else if (end.kind === "hit") {
        this.onHit(shot.owner, sim, end.target, def.power * shot.scale, def.element, def.magic, false, shot.kind);
      }
    }
    this.shots = rest;
  }

  /** その人が撃った、飛んでいる弾をすべて消す（部屋を出たとき） */
  clear(owner: string): void {
    this.shots = this.shots.filter((s) => s.owner !== owner);
  }

  /** 飛んでいる弾の数（テスト用） */
  get count(): number {
    return this.shots.length;
  }
}
