import { describe, expect, it } from "vitest";
import {
  BLINK_COOLDOWN,
  BLINK_DISTANCE,
  BLINK_MP_COST,
  FIREBALL_COOLDOWN,
  FIREBALL_MP_COST,
  MAGE_MAX_MP,
  MAGIC_BOLT_COOLDOWN,
  MAGIC_BOLT_MP_COST,
  SIM_DT,
  createMoveState,
  tryStartJobAttack,
  tryStartJobSkill,
  tryStartMageAttack,
  tryStartMageSkill,
  type CombatTarget,
} from "./index.js";

const open = () => true;
const target = (x: number, z: number, radius = 0.5): CombatTarget => ({ x, z, radius });

describe("魔道士の攻撃・スキルを始められるか", () => {
  const mage = () => createMoveState(0, 0, MAGE_MAX_MP);

  it("魔力弾：MP を使い、待ち時間ができる。待ち時間中・MP 不足・回避中は撃てない", () => {
    const s = mage();
    expect(tryStartMageAttack(s, [])).toBe(true);
    expect(s.mp).toBe(MAGE_MAX_MP - MAGIC_BOLT_MP_COST);
    expect(s.attackCooldownLeft).toBe(MAGIC_BOLT_COOLDOWN);
    expect(tryStartMageAttack(s, [])).toBe(false);
    s.attackCooldownLeft = 0;
    s.mp = MAGIC_BOLT_MP_COST - 0.1;
    expect(tryStartMageAttack(s, [])).toBe(false);
    expect(s.attackCooldownLeft).toBe(0);
    s.mp = 10;
    s.dodgeTimeLeft = 0.1;
    expect(tryStartMageAttack(s, [])).toBe(false);
  });

  it("魔力弾は、遠くの敵のほうへ向きを補正する（剣士より遠くまで）", () => {
    const s = mage();
    s.autoAim = false;
    s.facing = 0.2;
    tryStartMageAttack(s, [target(0, 12)]);
    expect(s.facing).toBeCloseTo(0, 5);
    // 補正の範囲より遠い・ずれの大きい敵には向き直らない
    const t = mage();
    t.autoAim = false;
    t.facing = 1;
    tryStartMageAttack(t, [target(0, 12), target(0, 40)]);
    expect(t.facing).toBe(1);
  });

  it("火球：スキル1。MP と待ち時間は別々で、瞬間移動とは独立", () => {
    const s = mage();
    expect(tryStartMageSkill(s, 1, [], open)).toBe(true);
    expect(s.mp).toBe(MAGE_MAX_MP - FIREBALL_MP_COST);
    expect(s.slashCooldownLeft).toBe(FIREBALL_COOLDOWN);
    expect(tryStartMageSkill(s, 1, [], open)).toBe(false);
    // 魔力弾と同時には出ない（通常攻撃の待ち時間も入る）
    expect(s.attackCooldownLeft).toBeGreaterThan(0);
    expect(tryStartMageSkill(s, 2, [], open)).toBe(true);
    expect(s.thrustCooldownLeft).toBe(BLINK_COOLDOWN);
    expect(s.mp).toBe(MAGE_MAX_MP - FIREBALL_MP_COST - BLINK_MP_COST);
  });

  it("瞬間移動：使うと位置が変わる。MP が足りなければ動かない", () => {
    const s = mage();
    s.mp = BLINK_MP_COST - 1;
    expect(tryStartMageSkill(s, 2, [], open)).toBe(false);
    expect(s.z).toBe(0);
    s.mp = BLINK_MP_COST;
    expect(tryStartMageSkill(s, 2, [], open)).toBe(true);
    expect(s.z).toBeCloseTo(BLINK_DISTANCE, 5);
    expect(s.mp).toBe(0);
  });

  it("職業で切り替わる：剣士は扇形の攻撃、魔道士は魔力弾（MP を使う）", () => {
    const sword = createMoveState(0, 0);
    expect(tryStartJobAttack("swordsman", sword, [])).toBe(true);
    expect(sword.mp).toBe(createMoveState(0, 0).mp);
    const wiz = mage();
    expect(tryStartJobAttack("mage", wiz, [])).toBe(true);
    expect(wiz.mp).toBeLessThan(MAGE_MAX_MP);
    // スキル1：剣士は斬り払い（MP 5）、魔道士は火球（MP 12）
    const a = createMoveState(0, 0);
    const mpA = a.mp;
    tryStartJobSkill("swordsman", a, 1, [], open);
    const b = mage();
    tryStartJobSkill("mage", b, 1, [], open);
    expect(mpA - a.mp).not.toBe(MAGE_MAX_MP - b.mp);
    expect(MAGE_MAX_MP - b.mp).toBe(FIREBALL_MP_COST);
  });
});
