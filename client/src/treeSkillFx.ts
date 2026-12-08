import type { Scene } from "@babylonjs/core/scene";
import {
  AIMED_ARC_DEG,
  AIMED_RANGE,
  CHARGE_ARC_DEG,
  DANCE_HITS,
  DANCE_HIT_INTERVAL,
  DANCE_RANGE,
  GALE_DISTANCE,
  GALE_WIDTH,
  CHARGE_RANGE,
  CLERIC_SUPPORT_RANGE,
  MANA_SLASH_ARC_DEG,
  MANA_SLASH_RANGE,
  PROVOKE_RADIUS,
  SKULL_ARC_DEG,
  SKULL_RANGE,
  SPREAD_ARROWS,
  SPREAD_RANGE,
  SPREAD_STEP_DEG,
  WATER_LANCE_RANGE,
  WATER_LANCE_WIDTH,
  WEAK_SHOT_RANGE,
  DISCORD_RADIUS,
  WHIRL_HITS,
  WHIRL_HIT_INTERVAL,
  WHIRL_RANGE,
  type ExtSkillId,
} from "@mmorpg/shared";
import { SwingEffect } from "./attackFx";
import { TREE_SKILL_FX } from "./sceneConfig";

/** 形（扇形か輪）：range は届く距離（m）、arcDeg は扇形の広さ（360 で輪） */
const SHAPES: Record<ExtSkillId, { range: number; arcDeg: number }> = {
  provoke: { range: PROVOKE_RADIUS, arcDeg: 360 },
  parry: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  flame_blade: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  mana_slash: { range: MANA_SLASH_RANGE, arcDeg: MANA_SLASH_ARC_DEG },
  blood_surge: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  whirlwind: { range: WHIRL_RANGE, arcDeg: 360 },
  charge_slash: { range: CHARGE_RANGE, arcDeg: CHARGE_ARC_DEG },
  skullsplit: { range: SKULL_RANGE, arcDeg: SKULL_ARC_DEG },
  stealth: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  poison_blade: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  dance: { range: DANCE_RANGE, arcDeg: 360 },
  gale: { range: GALE_DISTANCE, arcDeg: Math.round((Math.atan2(GALE_WIDTH, GALE_DISTANCE) * 360) / Math.PI) },
  aimed_shot: { range: AIMED_RANGE, arcDeg: AIMED_ARC_DEG },
  weak_shot: { range: WEAK_SHOT_RANGE, arcDeg: AIMED_ARC_DEG },
  spread_shot: { range: SPREAD_RANGE, arcDeg: SPREAD_STEP_DEG * SPREAD_ARROWS },
  trap: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  water_lance: { range: WATER_LANCE_RANGE, arcDeg: Math.round((Math.atan2(WATER_LANCE_WIDTH, WATER_LANCE_RANGE) * 360) / Math.PI) },
  fire_spirit: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  earth_spirit: { range: TREE_SKILL_FX.selfRingRadius, arcDeg: 360 },
  blessing_song: { range: CLERIC_SUPPORT_RANGE, arcDeg: 360 },
  purify: { range: CLERIC_SUPPORT_RANGE, arcDeg: 360 },
  discord: { range: DISCORD_RADIUS, arcDeg: 360 },
};

/** 何度か続けて見せるスキルの、回数と間隔（秒） */
const REPEATS: Partial<Record<ExtSkillId, { hits: number; interval: number }>> = {
  whirlwind: { hits: WHIRL_HITS, interval: WHIRL_HIT_INTERVAL },
  dance: { hits: DANCE_HITS, interval: DANCE_HIT_INTERVAL },
};

interface Pending {
  delay: number;
  id: ExtSkillId;
  x: number;
  y: number;
  z: number;
  facing: number;
}

/** スキルツリーの新しいスキルの見た目（当たったかどうかには関係しない。当たり判定は server） */
export class TreeSkillEffects {
  private fx = new Map<ExtSkillId, SwingEffect>();
  private pending: Pending[] = [];

  constructor(scene: Scene, name: string) {
    for (const id of Object.keys(SHAPES) as ExtSkillId[]) {
      const s = SHAPES[id];
      this.fx.set(id, new SwingEffect(scene, `${name}Tree${id}`, s.range, s.arcDeg, TREE_SKILL_FX[id]));
    }
  }

  /** 足元の位置 (x, groundY, z) で、facing の向きにスキルの見た目を出す。旋風斬り・円舞は何度か続ける */
  play(id: ExtSkillId, x: number, y: number, z: number, facing: number): void {
    this.fx.get(id)!.play(x, y, z, facing);
    const rep = REPEATS[id];
    if (!rep) return;
    for (let i = 1; i < rep.hits; i++) this.pending.push({ delay: rep.interval * i, id, x, y, z, facing });
  }

  update(dt: number): void {
    this.pending = this.pending.filter((p) => {
      p.delay -= dt;
      if (p.delay > 0) return true;
      this.fx.get(p.id)!.play(p.x, p.y, p.z, p.facing);
      return false;
    });
    for (const fx of this.fx.values()) fx.update(dt);
  }

  dispose(): void {
    for (const fx of this.fx.values()) fx.dispose();
  }
}
