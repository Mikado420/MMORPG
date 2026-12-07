import { describe, expect, it } from "vitest";
import {
  BLINK_COOLDOWN,
  BLINK_DISTANCE,
  BLINK_MP_COST,
  CAVE_HALLS,
  FIREBALL_BLAST_RADIUS,
  FIREBALL_COOLDOWN,
  FIREBALL_MP_COST,
  FIREBALL_RANGE,
  MAGE_MAX_MP,
  MAGIC_BOLT_COOLDOWN,
  MAGIC_BOLT_MP_COST,
  MAGIC_BOLT_RADIUS,
  MAGIC_BOLT_RANGE,
  MAGIC_BOLT_SPEED,
  MAGIC_PATH_STEP,
  SHOT_DEFS,
  SIM_DT,
  WORLD_HALF_SIZE,
  advanceShot,
  blink,
  createMoveState,
  inBlast,
  isCaveWalkable,
  launchShot,
  tryStartJobAttack,
  tryStartJobSkill,
  tryStartMageAttack,
  tryStartMageSkill,
  type CombatTarget,
  type MoveState,
  type ShotEnd,
} from "./index.js";

const open = () => true;
/** x が 10〜10.5 の間だけ壁（薄い壁）。x が 0 未満・30 以上も壁 */
const thinWall = (x: number) => x >= 0 && x < 30 && !(x >= 10 && x < 10.5);

const target = (x: number, z: number, radius = 0.5): CombatTarget => ({ x, z, radius });

/** 弾を撃ってから、決まった間隔で飛ばしつづけ、終わったときの結果を返す */
function fly<T extends CombatTarget>(
  facing: number,
  targets: T[],
  walkable: (x: number, z: number) => boolean,
  kind: "bolt" | "fireball" = "bolt",
  from = { x: 0, z: 0 },
): { end: ShotEnd<T>; ticks: number } {
  const def = SHOT_DEFS[kind];
  const shot = launchShot(from.x, from.z, facing, def.range);
  for (let i = 1; i < 10_000; i++) {
    const end = advanceShot(shot, def.speed * SIM_DT, def.radius, targets, walkable);
    if (end) return { end, ticks: i };
  }
  throw new Error("弾が終わらない");
}

describe("魔法の弾の飛び方（advanceShot）", () => {
  it("まっすぐ飛び、最初に触れた敵に当たる。手前の敵が先で、奥の敵には届かない", () => {
    const near = target(0, 8);
    const far = target(0, 14);
    const { end } = fly(0, [far, near], open);
    expect(end.kind).toBe("hit");
    if (end.kind === "hit") {
      expect(end.target).toBe(near);
      // 敵の体の手前（体の半径＋弾の半径）で触れる
      expect(end.z).toBeCloseTo(8 - 0.5 - MAGIC_BOLT_RADIUS, 5);
      expect(end.x).toBeCloseTo(0, 5);
    }
  });

  it("線からそれた敵には当たらず、飛びきって消える（届く距離は決まっている）", () => {
    const side = target(3, 8);
    const { end } = fly(0, [side], open);
    expect(end.kind).toBe("range");
    expect(end.x).toBeCloseTo(0, 5);
    // 弾は、体の外（銃口）から飛びはじめる
    expect(end.z).toBeGreaterThan(MAGIC_BOLT_RANGE - 0.1);
    expect(end.z).toBeLessThanOrEqual(MAGIC_BOLT_RANGE + 0.5);
  });

  it("体のふちをかすめる敵には当たり、少し外れたら当たらない（弾の半径ぶん太く判定する）", () => {
    const reach = 0.5 + MAGIC_BOLT_RADIUS;
    expect(fly(0, [target(reach - 0.02, 8)], open).end.kind).toBe("hit");
    expect(fly(0, [target(reach + 0.02, 8)], open).end.kind).toBe("range");
  });

  it("1回に大きく進んでも、間にいる小さな敵をすり抜けない（速さによらない）", () => {
    const shot = launchShot(0, 0, 0, 100);
    // 1回に 50m 進める。10m 先の小さな敵に、途中で当たる
    const t = target(0, 10, 0.1);
    const end = advanceShot(shot, 50, 0.05, [t], open);
    expect(end?.kind).toBe("hit");
    // 逆向きの敵（弾の後ろ）には当たらない
    const back = launchShot(0, 0, 0, 100);
    expect(advanceShot(back, 50, 0.05, [target(0, -10)], open)).toBeNull();
  });

  it("壁にぶつかると、その手前で消える。壁の向こうの敵には当たらない", () => {
    const wall = (x: number, z: number) => z < 6;
    const behind = target(0, 9);
    const { end } = fly(0, [behind], wall);
    expect(end.kind).toBe("wall");
    expect(end.z).toBeLessThan(6);
    expect(end.z).toBeGreaterThan(6 - MAGIC_PATH_STEP * 2);
  });

  it("薄い壁（敵の体より薄い）でも、すり抜けない。壁の手前の敵には当たる", () => {
    const wallZ = (x: number, z: number) => !(z >= 10 && z < 10.3);
    const { end } = fly(0, [target(0, 15)], wallZ);
    expect(end.kind).toBe("wall");
    const front = target(0, 7);
    expect(fly(0, [front, target(0, 15)], wallZ).end.kind).toBe("hit");
  });

  it("世界の外へは出ない（入れる場所の判定が甘くても）", () => {
    const shot = launchShot(WORLD_HALF_SIZE - 2, 0, Math.PI / 2, 30);
    const end = advanceShot(shot, 30, 0.3, [], open);
    expect(end?.kind).toBe("wall");
    expect(shot.x).toBeLessThanOrEqual(WORLD_HALF_SIZE);
  });

  it("壁に埋まった所から撃つと、その場で消える", () => {
    const end = advanceShot(launchShot(0, 0, 0, 20), 5, 0.3, [target(0, 3)], () => false);
    expect(end?.kind).toBe("wall");
  });

  it("魔力弾は、撃ったあと決まった時間で届く距離まで飛ぶ", () => {
    const { ticks, end } = fly(0, [], open);
    expect(end.kind).toBe("range");
    expect(ticks).toBe(Math.ceil(MAGIC_BOLT_RANGE / (MAGIC_BOLT_SPEED * SIM_DT)));
  });

  it("洞窟の壁には向きをばらして撃っても、壁の外へ出ない", () => {
    for (let i = 0; i < 360; i += 3) {
      const facing = (i * Math.PI) / 180;
      for (const kind of ["bolt", "fireball"] as const) {
        const def = SHOT_DEFS[kind];
        const shot = launchShot(0, 30, facing, def.range);
        for (let t = 0; t < 200; t++) {
          const end = advanceShot(shot, def.speed * SIM_DT, def.radius, [], isCaveWalkable);
          expect(isCaveWalkable(shot.x, shot.z) || t === 0).toBe(true);
          if (end) break;
        }
      }
    }
  });
});

describe("火球の爆発（inBlast）", () => {
  it("爆発の中心から、体が爆発の半径に届く敵だけを巻き込む", () => {
    const a = target(0, 0);
    const b = target(FIREBALL_BLAST_RADIUS + 0.5 - 0.01, 0, 0.5);
    const c = target(FIREBALL_BLAST_RADIUS + 0.5 + 0.1, 0, 0.5);
    expect(inBlast(0, 0, FIREBALL_BLAST_RADIUS, [a, b, c])).toEqual([a, b]);
  });

  it("火球の決まり：火属性で、爆発する。魔力弾は爆発しない", () => {
    expect(SHOT_DEFS.fireball.element).toBe("fire");
    expect(SHOT_DEFS.fireball.blast).toBe(FIREBALL_BLAST_RADIUS);
    expect(SHOT_DEFS.fireball.range).toBe(FIREBALL_RANGE);
    expect(SHOT_DEFS.bolt.blast).toBe(0);
    expect(SHOT_DEFS.bolt.element).toBe("none");
  });
});

describe("瞬間移動（blink）", () => {
  const at = (x: number, z: number, facing: number): MoveState => {
    const s = createMoveState(x, z, MAGE_MAX_MP);
    s.facing = facing;
    return s;
  };

  it("開けた場所では、向いている方へ決まった距離だけ移る", () => {
    const s = at(0, 0, Math.PI / 2);
    expect(blink(s, open)).toBeCloseTo(BLINK_DISTANCE, 5);
    expect(s.x).toBeCloseTo(BLINK_DISTANCE, 5);
    expect(s.z).toBeCloseTo(0, 5);
    const t = at(0, 0, 0);
    blink(t, open);
    expect(t.z).toBeCloseTo(BLINK_DISTANCE, 5);
  });

  it("壁の手前で止まる。壁の向こうへは行けない", () => {
    const s = at(0, 0, 0);
    const moved = blink(s, (_x, z) => z < 3);
    expect(s.z).toBeLessThan(3);
    expect(s.z).toBeGreaterThan(3 - MAGIC_PATH_STEP - 1e-6);
    expect(moved).toBeCloseTo(s.z, 5);
  });

  it("薄い壁でもすり抜けない", () => {
    const s = at(5, 0, Math.PI / 2);
    blink(s, (x) => thinWall(x));
    expect(s.x).toBeLessThan(10);
    expect(s.x).toBeGreaterThan(10 - MAGIC_PATH_STEP - 1e-6);
  });

  it("世界のふちでは、外へ出ない（入れる場所の判定がなくても）", () => {
    const e = at(WORLD_HALF_SIZE - 3, 0, Math.PI / 2);
    blink(e, undefined);
    expect(e.x).toBeLessThanOrEqual(WORLD_HALF_SIZE);
    expect(e.x).toBeGreaterThan(WORLD_HALF_SIZE - 3);
    const w = at(-WORLD_HALF_SIZE + 1, 0, -Math.PI / 2);
    blink(w, undefined);
    expect(w.x).toBeGreaterThanOrEqual(-WORLD_HALF_SIZE);
    const n = at(0, WORLD_HALF_SIZE, 0);
    expect(blink(n, undefined)).toBe(0);
    expect(n.z).toBe(WORLD_HALF_SIZE);
  });

  it("洞窟の中で、どこからどの向きに移っても、行き先と通り道は入れる場所だけ（壁の外へ抜けない）", () => {
    const rng = mulberry(7);
    let blocked = 0;
    for (const hall of CAVE_HALLS) {
      for (let i = 0; i < 400; i++) {
        // 広間の中のどこかから、ばらばらの向きへ
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * hall.r;
        const x = hall.x + Math.cos(a) * r;
        const z = hall.z + Math.sin(a) * r;
        if (!isCaveWalkable(x, z)) continue;
        const s = at(x, z, rng() * Math.PI * 2);
        const moved = blink(s, isCaveWalkable);
        if (moved < BLINK_DISTANCE - 1e-6) blocked++;
        expect(isCaveWalkable(s.x, s.z)).toBe(true);
        // 通り道を細かく見ても、入れない場所を決まった間隔以上の長さで通ってはいない
        // （壁の角をかすめる、それより短い欠けは見のがす）
        const dx = Math.sin(s.facing);
        const dz = Math.cos(s.facing);
        let run = 0;
        for (let d = 0; d <= moved; d += 0.01) {
          run = isCaveWalkable(x + dx * d, z + dz * d) ? 0 : run + 0.01;
          expect(run).toBeLessThan(MAGIC_PATH_STEP);
        }
      }
    }
    // 壁にぶつかるときもある（確かめが意味を持っている）
    expect(blocked).toBeGreaterThan(50);
  }, 30_000); // 細かく調べるので時間がかかる。混んだ環境で5秒を超えて落ちないようにする

  it("入れる場所の判定をしなくても、世界の中だけに収まる（ランダムな場所・向き）", () => {
    const rng = mulberry(11);
    for (let i = 0; i < 500; i++) {
      const s = at((rng() * 2 - 1) * WORLD_HALF_SIZE, (rng() * 2 - 1) * WORLD_HALF_SIZE, rng() * Math.PI * 2);
      blink(s, undefined);
      expect(Math.abs(s.x)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
      expect(Math.abs(s.z)).toBeLessThanOrEqual(WORLD_HALF_SIZE);
    }
  });
});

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
    s.facing = 0.2;
    tryStartMageAttack(s, [target(0, 12)]);
    expect(s.facing).toBeCloseTo(0, 5);
    // 補正の範囲より遠い・ずれの大きい敵には向き直らない
    const t = mage();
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

/** 毎回同じ並びになる乱数（テストが毎回同じ結果になるように） */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
