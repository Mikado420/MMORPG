import type { Scene } from "@babylonjs/core/scene";
import { SKILL_DEFS, SLASH_HIT_INTERVAL, type SkillId } from "@mmorpg/shared";
import { SwingEffect } from "./attackFx";
import { SKILL_FX } from "./sceneConfig";

/**
 * スキルの見た目。斬り払いは2回斬り、踏み込み斬りは1回斬る。
 * 当たったかどうかには関係しない（当たり判定は server）
 */
export class SkillEffects {
  private slash: SwingEffect;
  private thrust: SwingEffect;
  /** 斬り払いの2回目を出すまでの残り時間と、その位置。なければ負 */
  private secondIn = -1;
  private at = { x: 0, y: 0, z: 0, facing: 0 };

  constructor(scene: Scene, name: string) {
    const s = SKILL_DEFS[1];
    const t = SKILL_DEFS[2];
    this.slash = new SwingEffect(scene, `${name}Slash`, s.range, s.arcDeg, SKILL_FX.slashColor);
    this.thrust = new SwingEffect(scene, `${name}Thrust`, t.range, t.arcDeg, SKILL_FX.thrustColor);
  }

  /** 足元の位置 (x, groundY, z) で、facing の向きにスキルの斬撃を出す */
  play(skill: SkillId, x: number, groundY: number, z: number, facing: number): void {
    if (skill === 2) {
      this.thrust.play(x, groundY, z, facing);
      return;
    }
    this.slash.play(x, groundY, z, facing);
    this.at = { x, y: groundY, z, facing };
    this.secondIn = SLASH_HIT_INTERVAL;
  }

  update(dt: number): void {
    if (this.secondIn >= 0) {
      this.secondIn -= dt;
      if (this.secondIn < 0) this.slash.play(this.at.x, this.at.y, this.at.z, this.at.facing);
    }
    this.slash.update(dt);
    this.thrust.update(dt);
  }

  dispose(): void {
    this.slash.dispose();
    this.thrust.dispose();
  }
}
