import type { Scene } from "@babylonjs/core/scene";
import {
  CHARGE_ARC_DEG,
  CHARGE_RANGE,
  MANA_SLASH_ARC_DEG,
  MANA_SLASH_RANGE,
  PROVOKE_RADIUS,
  SKULL_ARC_DEG,
  SKULL_RANGE,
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

  /** 足元の位置 (x, groundY, z) で、facing の向きにスキルの見た目を出す。旋風斬りは何度か続ける */
  play(id: ExtSkillId, x: number, y: number, z: number, facing: number): void {
    this.fx.get(id)!.play(x, y, z, facing);
    if (id !== "whirlwind") return;
    for (let i = 1; i < WHIRL_HITS; i++) this.pending.push({ delay: WHIRL_HIT_INTERVAL * i, id, x, y, z, facing });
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
