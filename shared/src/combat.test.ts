import { describe, expect, it } from "vitest";
import {
  AIM_ASSIST_MAX_DEG,
  ATTACK_ARC_DEG,
  ATTACK_COOLDOWN,
  ATTACK_RANGE,
  DEFENSE_RATE,
  ELEMENT_STRONG_MULT,
  ELEMENT_WEAK_MULT,
  MIN_DAMAGE,
  SIM_DT,
  SWORDSMAN_STATS,
  aimAssistFacing,
  angleDiff,
  calcDamage,
  createMoveState,
  elementMultiplier,
  isInAttackFan,
  stepMovement,
  tryStartAttack,
  type CombatStats,
} from "./index.js";

const deg = (d: number) => (d * Math.PI) / 180;

describe("属性", () => {
  it("火→風→地→水→火 の輪で有利・不利が決まる", () => {
    expect(elementMultiplier("fire", "wind")).toBe(ELEMENT_STRONG_MULT);
    expect(elementMultiplier("wind", "earth")).toBe(ELEMENT_STRONG_MULT);
    expect(elementMultiplier("earth", "water")).toBe(ELEMENT_STRONG_MULT);
    expect(elementMultiplier("water", "fire")).toBe(ELEMENT_STRONG_MULT);
    expect(elementMultiplier("wind", "fire")).toBe(ELEMENT_WEAK_MULT);
    expect(elementMultiplier("fire", "earth")).toBe(1);
  });

  it("光と闇はお互いに弱点。無属性は倍率なし", () => {
    expect(elementMultiplier("light", "dark")).toBe(ELEMENT_STRONG_MULT);
    expect(elementMultiplier("dark", "light")).toBe(ELEMENT_STRONG_MULT);
    expect(elementMultiplier("none", "wind")).toBe(1);
    expect(elementMultiplier("fire", "none")).toBe(1);
  });
});

describe("calcDamage", () => {
  const target: CombatStats = { maxHp: 100, attack: 0, defense: 10, element: "wind" };

  it("攻撃力×属性の倍率 − 防御力×DEFENSE_RATE", () => {
    expect(calcDamage(20, "none", target)).toBe(Math.round(20 - 10 * DEFENSE_RATE));
    expect(calcDamage(20, "fire", target)).toBe(Math.round(20 * ELEMENT_STRONG_MULT - 10 * DEFENSE_RATE));
  });

  it("防御力が高くても最低ダメージは入る", () => {
    expect(calcDamage(1, "none", { ...target, defense: 999 })).toBe(MIN_DAMAGE);
  });
});

describe("通常攻撃の扇形", () => {
  const r = 0.5;

  it("正面の届く距離なら当たり、遠すぎると外れる", () => {
    expect(isInAttackFan(0, 0, 0, { x: 0, z: ATTACK_RANGE + r - 0.01, radius: r })).toBe(true);
    expect(isInAttackFan(0, 0, 0, { x: 0, z: ATTACK_RANGE + r + 0.01, radius: r })).toBe(false);
  });

  it("扇形の外（真後ろ・真横の先）には当たらない", () => {
    expect(isInAttackFan(0, 0, 0, { x: 0, z: -2, radius: r })).toBe(false);
    const outside = deg(ATTACK_ARC_DEG / 2 + 25);
    expect(isInAttackFan(0, 0, 0, { x: Math.sin(outside) * 2, z: Math.cos(outside) * 2, radius: r })).toBe(false);
    const inside = deg(ATTACK_ARC_DEG / 2 - 5);
    expect(isInAttackFan(0, 0, 0, { x: Math.sin(inside) * 2, z: Math.cos(inside) * 2, radius: r })).toBe(true);
  });

  it("体が重なっていれば向きに関係なく当たる", () => {
    expect(isInAttackFan(0, 0, Math.PI, { x: 0, z: 0.3, radius: r })).toBe(true);
  });

  it("向きの差は近い回り方で測る", () => {
    expect(angleDiff(deg(170), deg(-170))).toBeCloseTo(deg(20));
    expect(angleDiff(0, Math.PI * 4)).toBeCloseTo(0);
  });
});

describe("向きの補正", () => {
  it("少しずれた近くの相手へ向き直る", () => {
    const f = aimAssistFacing(0, 0, 0, [{ x: 1, z: 2, radius: 0.5 }]);
    expect(f).toBeCloseTo(Math.atan2(1, 2));
  });

  it("大きくずれた相手や、遠い相手には向き直らない", () => {
    const a = deg(AIM_ASSIST_MAX_DEG + 10);
    expect(aimAssistFacing(0, 0, 0, [{ x: Math.sin(a) * 2, z: Math.cos(a) * 2, radius: 0.5 }])).toBe(0);
    expect(aimAssistFacing(0, 0, 0, [{ x: 0, z: 30, radius: 0.5 }])).toBe(0);
  });

  it("候補が複数なら一番近い相手", () => {
    const f = aimAssistFacing(0, 0, 0, [
      { x: 2, z: 3, radius: 0.5 },
      { x: -0.5, z: 1.5, radius: 0.5 },
    ]);
    expect(f).toBeCloseTo(Math.atan2(-0.5, 1.5));
  });
});

describe("tryStartAttack", () => {
  it("待ち時間の間は攻撃できず、過ぎたらまた攻撃できる", () => {
    const s = createMoveState();
    expect(tryStartAttack(s, [])).toBe(true);
    expect(s.attackCooldownLeft).toBe(ATTACK_COOLDOWN);
    expect(tryStartAttack(s, [])).toBe(false);
    const ticks = Math.ceil(ATTACK_COOLDOWN / SIM_DT) + 1;
    for (let i = 0; i < ticks; i++) stepMovement(s, { mx: 0, mz: 0, dodge: false }, SIM_DT);
    expect(tryStartAttack(s, [])).toBe(true);
  });

  it("回避中は攻撃できない", () => {
    const s = createMoveState();
    stepMovement(s, { mx: 0, mz: 0, dodge: true }, SIM_DT);
    expect(tryStartAttack(s, [])).toBe(false);
  });

  it("剣士の強さは定数から作る", () => {
    expect(SWORDSMAN_STATS.maxHp).toBeGreaterThan(0);
    expect(SWORDSMAN_STATS.attack).toBeGreaterThan(0);
  });
});
