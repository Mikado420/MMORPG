import type { Scene } from "@babylonjs/core/scene";
import { MELEE_ATTACK_DEFS, MELEE_SKILL_DEFS, type MeleeJob, type FanDef } from "@mmorpg/shared";
import { SwingEffect } from "./attackFx";
import { MELEE_FX } from "./sceneConfig";

interface Pending {
  delay: number;
  fx: SwingEffect;
  x: number;
  y: number;
  z: number;
  facing: number;
}

/**
 * 剣闘士・盗賊の斬撃の見た目。連続で斬るものは、間をあけて同じ斬撃を繰り返す。
 * 当たったかどうかには関係しない（当たり判定は server）
 */
export class MeleeEffects {
  private fx: Record<string, SwingEffect> = {};

  private get(key: string): SwingEffect {
    return this.fx[key]!;
  }
  private pending: Pending[] = [];

  constructor(scene: Scene, name: string) {
    for (const job of ["gladiator", "thief"] as const) {
      const color = MELEE_FX[job];
      const a = MELEE_ATTACK_DEFS[job];
      this.fx[`${job}-a`] = new SwingEffect(scene, `${name}${job}A`, a.range, a.arcDeg, color);
      const s1 = MELEE_SKILL_DEFS[job][1];
      if (s1.kind === "fan") this.fx[`${job}-1`] = new SwingEffect(scene, `${name}${job}S1`, s1.fan.range, s1.fan.arcDeg, color);
    }
    // 跳躍斬りは着地点の周りの輪、回り込みは小さな輪
    this.fx["gladiator-2"] = new SwingEffect(scene, `${name}Leap`, MELEE_SKILL_DEFS.gladiator[2].radius, 360, MELEE_FX.gladiatorLeap);
    this.fx["thief-2"] = new SwingEffect(scene, `${name}Flank`, MELEE_FX.flankRingRadius, 360, MELEE_FX.thiefFlank);
  }

  /** 通常攻撃（足元の位置 (x, groundY, z) で facing の向き） */
  attack(job: MeleeJob, x: number, y: number, z: number, facing: number): void {
    this.fan(this.get(`${job}-a`), MELEE_ATTACK_DEFS[job], x, y, z, facing);
  }

  /** スキル（位置は使ったあとの足元。跳躍斬り・回り込みは着地点に輪を出す） */
  skill(job: MeleeJob, skill: 1 | 2, x: number, y: number, z: number, facing: number): void {
    const def = MELEE_SKILL_DEFS[job][skill];
    const fx = this.get(`${job}-${skill}`);
    if (def.kind === "fan") this.fan(fx, def.fan, x, y, z, facing);
    else fx.play(x, y, z, facing);
  }

  private fan(fx: SwingEffect, def: FanDef, x: number, y: number, z: number, facing: number): void {
    fx.play(x, y, z, facing);
    for (let i = 1; i < def.hits; i++) this.pending.push({ delay: def.hitInterval * i, fx, x, y, z, facing });
  }

  update(dt: number): void {
    this.pending = this.pending.filter((p) => {
      p.delay -= dt;
      if (p.delay > 0) return true;
      p.fx.play(p.x, p.y, p.z, p.facing);
      return false;
    });
    for (const fx of Object.values(this.fx)) fx.update(dt);
  }

  dispose(): void {
    for (const fx of Object.values(this.fx)) fx.dispose();
  }
}
