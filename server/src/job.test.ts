import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EQUIP_DEFS,
  HEIGHTMAP_SIZE,
  MAGE_MAX_HP,
  MAGE_MAX_MP,
  MAX_GEAR_BAG,
  NPCS,
  NPC_CONFIG,
  PLAZA_X,
  PLAZA_Z,
  SIM_DT,
  STARTER_STATS,
  SWORDSMAN_MAX_HP,
  SWORDSMAN_MAX_MP,
  jobStats,
  migrateSave,
  newPlayerSave,
  starterWeapon,
  totalEquipBonus,
  type EquipSave,
} from "@mmorpg/shared";
import { learnSkills } from "../test/skilled.js";
import { PlayerProgress } from "./playerProgress.js";
import { WorldSim } from "./worldSim.js";

// 転職：神官の近くでだけ。職業ごとのレベル・経験値が残り、装備は職業に合わせて入れ替わる

const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
const heights = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
const TICK_MS = SIM_DT * 1000;

const priest = NPCS.find((n) => n.role === "priest")!;
const PRIEST_SPOT = { x: PLAZA_X + priest.dx, z: PLAZA_Z + priest.dz + 1 };

const sword = (quality = 1, plus = 0): EquipSave => ({ id: "wood_sword", quality, plus });
const staff = (quality = 1, plus = 0): EquipSave => ({ id: "apprentice_staff", quality, plus });

function setup(progress = new PlayerProgress(learnSkills())): { sim: WorldSim; progress: PlayerProgress } {
  const sim = new WorldSim(heights, { spawns: [] });
  sim.addPlayer("a", PRIEST_SPOT, progress);
  sim.takeEquipmentUpdates();
  return { sim, progress };
}

const snap = (sim: WorldSim) => sim.snapshot().find((p) => p.id === "a")!;

describe("転職（WorldSim・server が決める）", () => {
  it("神官の近くで魔道士になれる。強さ・MP・杖が魔道士のものになり、装備の知らせが届く", () => {
    const { sim, progress } = setup();
    expect(snap(sim)).toMatchObject({ job: "swordsman", maxHp: STARTER_STATS.maxHp, maxMp: SWORDSMAN_MAX_MP });
    expect(sim.changeJob("a", "mage")).toEqual({ ok: true, job: "mage" });
    expect(progress.job).toBe("mage");
    expect(progress.equipped("weapon")).toEqual(starterWeapon("mage"));
    // 剣は捨てずに袋へ
    expect(progress.equipmentView().gear).toEqual([sword()]);
    expect(snap(sim)).toMatchObject({ job: "mage", maxMp: MAGE_MAX_MP, mp: MAGE_MAX_MP });
    expect(sim.stats("a")).toMatchObject({
      maxHp: MAGE_MAX_HP,
      attack: jobStats("mage").attack + EQUIP_DEFS.apprentice_staff.attack,
    });
    expect(sim.stats("a")!.defense).toBe(jobStats("mage").defense + EQUIP_DEFS.cloth_clothes.defense);
    expect(sim.takeEquipmentUpdates().map(([id, v]) => [id, v.job])).toEqual([["a", "mage"]]);
    expect(progress.dirty).toBe(true);
  });

  it("神官から離れていると転職できない。倒れていても、今の職業と同じでも、知らない職業でもできない（何も変わらない）", () => {
    const far = setup();
    far.sim.teleport("a", PLAZA_X, PLAZA_Z - 40);
    expect(far.sim.changeJob("a", "mage")).toEqual({ ok: false, reason: "far" });
    expect(far.progress.job).toBe("swordsman");
    expect(far.progress.equipped("weapon")).toEqual(sword());

    // 話しかけられる距離よりは少し遠くても、歩いてずれるぶんは許す
    const edge = setup();
    edge.sim.teleport("a", PLAZA_X + priest.dx + NPC_CONFIG.talkRange + 1, PLAZA_Z + priest.dz);
    expect(edge.sim.changeJob("a", "mage")).toEqual({ ok: true, job: "mage" });

    const dead = setup();
    dead.sim.setHp("a", 0);
    expect(dead.sim.changeJob("a", "mage")).toEqual({ ok: false, reason: "dead" });

    const same = setup();
    expect(same.sim.changeJob("a", "swordsman")).toEqual({ ok: false, reason: "same" });
    for (const bad of ["dragon", 1, null, undefined, { job: "mage" }]) {
      expect(same.sim.changeJob("a", bad)).toEqual({ ok: false, reason: "unknown" });
    }
    expect(same.progress.job).toBe("swordsman");
    expect(same.sim.changeJob("nobody", "mage")).toBeNull();
  });

  it("レベル・経験値は職業ごとに残る（剣士に戻すと、剣士のレベルが元のまま）", () => {
    const { sim, progress } = setup();
    progress.gainExp(60);
    const swordLevel = { level: progress.level, exp: progress.exp };
    expect(swordLevel.level).toBeGreaterThan(1);
    sim.changeJob("a", "mage");
    // 魔道士はレベル1から。レベルの表示も魔道士のもの
    expect(snap(sim)).toMatchObject({ level: 1, exp: 0 });
    progress.gainExp(25);
    const mageLevel = { level: progress.level, exp: progress.exp };
    expect(mageLevel.level).toBeGreaterThan(1);
    expect(snap(sim)).toMatchObject(mageLevel);
    sim.changeJob("a", "swordsman");
    expect(snap(sim)).toMatchObject(swordLevel);
    expect(progress.jobLevels()).toMatchObject({ swordsman: swordLevel, mage: mageLevel, hunter: { level: 1, exp: 0 } });
    // 魔道士に戻しても、魔道士のレベルがそのまま
    sim.changeJob("a", "mage");
    expect(snap(sim)).toMatchObject(mageLevel);
  });

  it("保存して読み込んでも、職業・職業ごとのレベル・経験値・装備が残る", () => {
    const { sim, progress } = setup();
    progress.gainExp(40);
    sim.changeJob("a", "mage");
    progress.gainExp(15);
    const loaded = new PlayerProgress(migrateSave(JSON.parse(JSON.stringify(progress.toSave())))!);
    expect(loaded.job).toBe("mage");
    expect(loaded.jobLevels()).toEqual(progress.jobLevels());
    expect(loaded.equipped("weapon")).toEqual(starterWeapon("mage"));
    expect(loaded.equipmentView().gear).toEqual([sword()]);
    // 読み込んだ記録で入った部屋でも、魔道士の強さ
    const again = new WorldSim(heights, { spawns: [] });
    again.addPlayer("b", PRIEST_SPOT, loaded);
    expect(again.stats("b")!.maxHp).toBe(jobStats("mage", loaded.level).maxHp);
    expect(again.snapshot()[0]).toMatchObject({ job: "mage", maxMp: MAGE_MAX_MP });
  });

  it("剣士→魔道士→剣士で、武器が増えも減りもしない。強化した剣も戻ってくる", () => {
    const save = newPlayerSave("a");
    save.equipment.weapon = sword(4, 5);
    const { sim, progress } = setup(new PlayerProgress(save));
    sim.changeJob("a", "mage");
    expect(progress.equipmentView().gear).toEqual([sword(4, 5)]);
    sim.changeJob("a", "swordsman");
    expect(progress.equipped("weapon")).toEqual(sword(4, 5));
    expect(progress.equipmentView().gear).toEqual([starterWeapon("mage")]);
    sim.changeJob("a", "mage");
    expect(progress.equipped("weapon")).toEqual(starterWeapon("mage"));
    expect(progress.equipmentView().gear).toEqual([sword(4, 5)]);
  });

  it("袋にその職業の武器があれば、新しい武器は渡さずそれを着ける（一番強いもの）", () => {
    const save = newPlayerSave("a");
    save.gear = [staff(1, 0), staff(3, 2), { id: "copper_sword", quality: 1, plus: 0 }];
    const { sim, progress } = setup(new PlayerProgress(save));
    sim.changeJob("a", "mage");
    expect(progress.equipped("weapon")).toEqual(staff(3, 2));
    expect(progress.equipmentView().gear).toHaveLength(3);
    expect(progress.equipmentView().gear.filter((g) => g.id === "apprentice_staff")).toHaveLength(1);
    // 攻撃力に強化ぶんが反映される
    expect(sim.stats("a")!.attack).toBe(jobStats("mage").attack + totalEquipBonus(progress.toSave().equipment).attack);
  });

  it("外す武器を入れる袋がないときは転職できず、何も変わらない（袋に杖があれば入れ替えて転職できる）", () => {
    const save = newPlayerSave("a");
    save.gear = Array.from({ length: MAX_GEAR_BAG }, () => ({ id: "cloth_clothes", quality: 1, plus: 0 }));
    const { sim, progress } = setup(new PlayerProgress(save));
    progress.gainExp(30);
    const before = JSON.stringify(progress.toSave());
    expect(sim.changeJob("a", "mage")).toEqual({ ok: false, reason: "bag_full" });
    expect(JSON.stringify(progress.toSave())).toBe(before);
    expect(snap(sim).job).toBe("swordsman");

    save.gear[0] = staff();
    const swap = setup(new PlayerProgress(save));
    expect(swap.sim.changeJob("a", "mage")).toEqual({ ok: true, job: "mage" });
    expect(swap.progress.equipmentView().gear).toHaveLength(MAX_GEAR_BAG);
  });

  it("職業に合わない武器は着けられない（剣士は杖を、魔道士は剣を）。防具は誰でも着けられる", () => {
    const save = newPlayerSave("a");
    save.gear = [staff(), { id: "leather_armor", quality: 1, plus: 0 }];
    const { sim, progress } = setup(new PlayerProgress(save));
    sim.equip("a", 0);
    expect(progress.equipped("weapon")).toEqual(sword());
    sim.equip("a", 1);
    expect(progress.equipped("armor")).toEqual({ id: "leather_armor", quality: 1, plus: 0 });

    sim.changeJob("a", "mage");
    const gear = progress.equipmentView().gear;
    const swordIndex = gear.findIndex((g) => g.id === "wood_sword");
    expect(swordIndex).toBeGreaterThanOrEqual(0);
    sim.equip("a", swordIndex);
    expect(progress.equipped("weapon")).toEqual(starterWeapon("mage")); // 変わらない
    expect(progress.equipmentView().gear).toEqual(gear);
  });

  it("転職したあと、HP は割合を保ち、スキルの待ち時間は消える。転職したあとの復活でも MP が合っている", () => {
    const { sim } = setup();
    sim.setHp("a", Math.round(SWORDSMAN_MAX_HP * 0.5));
    sim.receiveInputs("a", [{ seq: 1, mx: 0, mz: 0.01, dodge: false, skill: 1 }]);
    sim.tick(TICK_MS);
    expect(snap(sim).slashCooldownLeft).toBeGreaterThan(0);
    sim.changeJob("a", "mage");
    expect(snap(sim).hp).toBeGreaterThan(0);
    expect(snap(sim).hp / snap(sim).maxHp).toBeCloseTo(0.5, 1);
    expect(snap(sim).slashCooldownLeft).toBe(0);
    // 倒れて復活したあと、魔道士の MP の最大値で立つ
    sim.setHp("a", 0);
    for (let i = 0; i < 8 / SIM_DT; i++) sim.tick(TICK_MS);
    expect(snap(sim)).toMatchObject({ hp: MAGE_MAX_HP, mp: MAGE_MAX_MP });
  });

  it("剣士に戻ると、斬り払いが出る（魔道士のスキルではない）", () => {
    const { sim } = setup();
    sim.changeJob("a", "mage");
    sim.changeJob("a", "swordsman");
    sim.receiveInputs("a", [{ seq: 1, mx: 0, mz: 0.01, dodge: false, skill: 1 }]);
    sim.tick(TICK_MS);
    // 斬り払いの MP の消費（剣士のもの）
    expect(snap(sim).mp).toBeLessThan(SWORDSMAN_MAX_MP);
    expect(snap(sim).mp).toBeGreaterThan(SWORDSMAN_MAX_MP - 10);
    expect(sim.shotCount).toBe(0);
  });
});
