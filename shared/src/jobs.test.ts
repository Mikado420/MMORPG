import { describe, expect, it } from "vitest";
import {
  EQUIP_DEFS,
  EQUIP_IDS,
  JOB_DEFS,
  JOB_IDS,
  MAGE_MAX_HP,
  MAX_GEAR_BAG,
  SWORDSMAN_MAX_HP,
  adaptEquipmentToJob,
  canEquip,
  jobMaxMp,
  jobStats,
  migrateSave,
  newPlayerSave,
  starterEquipment,
  starterWeapon,
  type EquipSave,
} from "./index.js";

const sword = (quality = 1, plus = 0): EquipSave => ({ id: "wood_sword", quality, plus });
const staff = (quality = 1, plus = 0): EquipSave => ({ id: "apprentice_staff", quality, plus });
const cloth: EquipSave = { id: "cloth_clothes", quality: 1, plus: 0 };

describe("職業ごとの決まり", () => {
  it("魔道士は剣士より打たれ弱く、MP が多い。職業ごとに別の値を返す（書き換えても元に影響しない）", () => {
    expect(jobStats("swordsman").maxHp).toBe(SWORDSMAN_MAX_HP);
    expect(jobStats("mage").maxHp).toBe(MAGE_MAX_HP);
    expect(MAGE_MAX_HP).toBeLessThan(SWORDSMAN_MAX_HP);
    expect(jobMaxMp("mage")).toBeGreaterThan(jobMaxMp("swordsman"));
    const s = jobStats("mage");
    s.maxHp = 1;
    expect(jobStats("mage").maxHp).toBe(MAGE_MAX_HP);
    for (const job of JOB_IDS) expect(JOB_DEFS[job].id).toBe(job);
  });

  it("最初の武器は、その職業が着けられる武器", () => {
    expect(canEquip("swordsman", "weapon", starterWeapon("swordsman"))).toBe(true);
    expect(canEquip("mage", "weapon", starterWeapon("mage"))).toBe(true);
    expect(canEquip("swordsman", "weapon", starterWeapon("mage"))).toBe(false);
    expect(canEquip("mage", "weapon", starterWeapon("swordsman"))).toBe(false);
  });

  it("武器は職業で決まり、防具は誰でも着けられる。枠違いは着けられない", () => {
    for (const id of EQUIP_IDS) {
      const def = EQUIP_DEFS[id];
      const e: EquipSave = { id, quality: 1, plus: 0 };
      for (const job of JOB_IDS) {
        expect(canEquip(job, def.slot, e)).toBe(def.slot === "armor" || def.job === job);
        expect(canEquip(job, def.slot === "weapon" ? "armor" : "weapon", e)).toBe(false);
      }
    }
  });
});

describe("職業に合わせた装備の整え（adaptEquipmentToJob）", () => {
  it("剣を着けた剣士が魔道士になると、剣は袋へ、最初の杖を着ける。防具はそのまま", () => {
    const out = adaptEquipmentToJob("mage", starterEquipment(), [], true)!;
    expect(out.equipment.weapon).toEqual(starterWeapon("mage"));
    expect(out.equipment.armor).toEqual(cloth);
    expect(out.gear).toEqual([sword()]);
  });

  it("袋にその職業の武器があれば、新しく渡さずそれを着ける。一番強いもの（同じなら前のもの）を選ぶ", () => {
    const eq = { weapon: sword(2, 3), armor: cloth };
    const out = adaptEquipmentToJob("mage", eq, [staff(1, 0), staff(3, 1), staff(3, 1)], true)!;
    expect(out.equipment.weapon).toEqual(staff(3, 1));
    // 着ける杖があった場所に、外した剣が入る（袋の数は増えない）
    expect(out.gear).toEqual([staff(1, 0), sword(2, 3), staff(3, 1)]);
  });

  it("往復しても、武器は増えも減りもしない（剣士→魔道士→剣士）", () => {
    const first = adaptEquipmentToJob("mage", starterEquipment(), [], true)!;
    const back = adaptEquipmentToJob("swordsman", first.equipment, first.gear, true)!;
    expect(back.equipment).toEqual(starterEquipment());
    expect(back.gear).toEqual([starterWeapon("mage")]);
    const again = adaptEquipmentToJob("mage", back.equipment, back.gear, true)!;
    expect(again.equipment.weapon).toEqual(starterWeapon("mage"));
    expect(again.gear).toEqual([sword()]);
  });

  it("武器を外していても、転職すると武器を着ける（fillEmpty）。読み込みのとき（fillEmpty でない）は外したまま", () => {
    const eq = { weapon: null, armor: cloth };
    expect(adaptEquipmentToJob("mage", eq, [], true)!.equipment.weapon).toEqual(starterWeapon("mage"));
    expect(adaptEquipmentToJob("mage", eq, [], false)!.equipment.weapon).toBeNull();
    // 袋に杖があるなら、それを着ける（袋から減る）
    const out = adaptEquipmentToJob("mage", eq, [staff(2, 0)], true)!;
    expect(out.equipment.weapon).toEqual(staff(2, 0));
    expect(out.gear).toEqual([]);
  });

  it("着ける武器が決まっていても合う武器なら変えない", () => {
    const eq = { weapon: staff(4, 2), armor: null };
    const out = adaptEquipmentToJob("mage", eq, [staff(5, 5)], true)!;
    expect(out.equipment).toEqual(eq);
    expect(out.gear).toEqual([staff(5, 5)]);
  });

  it("袋がいっぱいで、外す武器を入れる場所がないときは null（何も変えない）。袋に杖があれば入れ替えられる", () => {
    const full = Array.from({ length: MAX_GEAR_BAG }, () => cloth);
    const eq = starterEquipment();
    expect(adaptEquipmentToJob("mage", eq, full, true)).toBeNull();
    // 渡したものは書き換えない
    expect(eq).toEqual(starterEquipment());
    expect(full).toHaveLength(MAX_GEAR_BAG);
    const withStaff = [...full.slice(1), staff()];
    const out = adaptEquipmentToJob("mage", eq, withStaff, true)!;
    expect(out.equipment.weapon).toEqual(staff());
    expect(out.gear).toHaveLength(MAX_GEAR_BAG);
    expect(out.gear).toContainEqual(sword());
  });

  it("渡した記録は書き換えない（結果は別のもの）", () => {
    const eq = { weapon: sword(), armor: cloth };
    const gear = [staff()];
    const out = adaptEquipmentToJob("mage", eq, gear, true)!;
    out.gear[0]!.quality = 5;
    out.equipment.armor!.quality = 5;
    expect(gear[0]!.quality).toBe(1);
    expect(eq.armor.quality).toBe(1);
  });
});

describe("6職業（E1）", () => {
  it("6職業すべてに、強さ・MP・最初の武器（その職業が着けられる）がある", () => {
    expect(JOB_IDS).toHaveLength(6);
    for (const job of JOB_IDS) {
      expect(JOB_DEFS[job].summary.length).toBeGreaterThan(0);
      expect(jobStats(job).maxHp).toBeGreaterThan(0);
      expect(jobMaxMp(job)).toBeGreaterThan(0);
      expect(canEquip(job, "weapon", starterWeapon(job))).toBe(true);
    }
    expect(new Set(JOB_IDS.map((j) => starterWeapon(j).id)).size).toBe(6);
  });

  it("剣士・魔道士だけの古い保存データを読むと、新しい4職業は Lv1 から。元のレベルは残る", () => {
    const old = JSON.parse(JSON.stringify(newPlayerSave("古い")));
    old.jobs = { swordsman: { level: 7, exp: 30 }, mage: { level: 3, exp: 5 } };
    const loaded = migrateSave(old)!;
    expect(loaded.jobs.swordsman).toEqual({ level: 7, exp: 30 });
    expect(loaded.jobs.mage).toEqual({ level: 3, exp: 5 });
    for (const j of ["gladiator", "thief", "hunter", "cleric"] as const) expect(loaded.jobs[j]).toEqual({ level: 1, exp: 0 });
  });

  it("転職の往復で、職業ごとのレベルは別々に残る", () => {
    const save = newPlayerSave("往復");
    save.jobs.swordsman = { level: 5, exp: 0 };
    save.job = "hunter";
    save.jobs.hunter = { level: 2, exp: 1 };
    const loaded = migrateSave(JSON.parse(JSON.stringify(save)))!;
    expect(loaded.job).toBe("hunter");
    expect(loaded.jobs.hunter.level).toBe(2);
    expect(loaded.jobs.swordsman.level).toBe(5);
    expect(loaded.equipment.weapon).toEqual(starterWeapon("hunter"));
  });
});
