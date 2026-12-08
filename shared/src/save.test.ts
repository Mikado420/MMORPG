import { describe, expect, it } from "vitest";
import {
  EQUIP_MAX_PLUS,
  EQUIP_MAX_QUALITY,
  MAX_GEAR_BAG,
  starterEquipment,
  MAX_ITEM_STACK,
  MAX_GOLD,
  POIS,
  MAX_LEVEL,
  PLAYER_NAME_MAX,
  SAVE_VERSION,
  defaultName,
  isSaveToken,
  migrateSave,
  newPlayerSave,
  sanitizeName,
} from "./index.js";

describe("保存データ", () => {
  it("今の版の記録は、そのまま読める", () => {
    const save = newPlayerSave("テスト");
    save.jobs.swordsman = { level: 4, exp: 12 };
    save.items = [{ item: "slime_jelly", count: 3 }];
    save.equipment.weapon = { id: "wood_sword", quality: 2, plus: 1 };
    const loaded = migrateSave(JSON.parse(JSON.stringify(save)));
    expect(loaded).toEqual(save);
  });

  it("版0（第2段階の形：レベル・経験値・持ち物だけ）を、剣士の記録として読み替える", () => {
    const old = { level: 3, exp: 7, items: [{ item: "rabbit_fur", count: 2 }] };
    const loaded = migrateSave(old, "冒険者0001")!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.name).toBe("冒険者0001");
    expect(loaded.job).toBe("swordsman");
    expect(loaded.jobs.swordsman).toEqual({ level: 3, exp: 7 });
    expect(loaded.jobs.mage).toEqual({ level: 1, exp: 0 });
    expect(loaded.items).toEqual([{ item: "rabbit_fur", count: 2 }]);
    expect(loaded.equipment).toEqual(starterEquipment());
    expect(loaded.gear).toEqual([]);
    expect(loaded.enhanceFails).toBe(0);
    expect(loaded.crafts.smithing).toEqual({ level: 1, exp: 0 });
  });

  it("おかしな値は直し、知らないアイテムは捨てる", () => {
    const loaded = migrateSave({
      version: 1,
      name: "  ",
      job: "dragon",
      jobs: { swordsman: { level: 999, exp: 5 }, mage: "x" },
      items: [
        { item: "slime_jelly", count: 1e9 },
        { item: "unknown", count: 3 },
        { item: "beast_meat", count: 2 },
        { item: "beast_meat", count: 1 },
      ],
      equipment: { weapon: { id: "a", quality: 99, plus: -1 }, armor: { id: 5 } },
    }, "代わりの名前")!;
    expect(loaded.name).toBe("代わりの名前");
    expect(loaded.job).toBe("swordsman");
    expect(loaded.jobs.swordsman).toEqual({ level: MAX_LEVEL, exp: 0 });
    expect(loaded.jobs.mage).toEqual({ level: 1, exp: 0 });
    expect(loaded.items).toEqual([
      { item: "slime_jelly", count: MAX_ITEM_STACK },
      { item: "beast_meat", count: 3 },
    ]);
    // 知らない種類の装備は捨て、版1 の空いた枠には最初の装備が入る
    expect(loaded.equipment).toEqual(starterEquipment());
  });

  it("版1（装備の枠が空だった公開中のデータ）は、最初の装備を持たせて版2 に読み替える。ほかは変えない", () => {
    const v1 = {
      version: 1,
      name: "公開中の人",
      job: "swordsman",
      jobs: { swordsman: { level: 6, exp: 40 }, mage: { level: 1, exp: 0 } },
      items: [{ item: "slime_jelly", count: 9 }],
      equipment: { weapon: null, armor: null },
      crafts: { smithing: { level: 1, exp: 0 } },
    };
    const loaded = migrateSave(v1)!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.recipes).toEqual([]);
    expect(loaded.name).toBe("公開中の人");
    expect(loaded.jobs.swordsman).toEqual({ level: 6, exp: 40 });
    expect(loaded.items).toEqual([{ item: "slime_jelly", count: 9 }]);
    expect(loaded.equipment).toEqual({
      weapon: { id: "wood_sword", quality: 1, plus: 0 },
      armor: { id: "cloth_clothes", quality: 1, plus: 0 },
    });
    expect(loaded.gear).toEqual([]);
    // 読み替えたものを保存してもう一度読んでも、同じ
    expect(migrateSave(JSON.parse(JSON.stringify(loaded)))).toEqual(loaded);
  });

  it("版1 に装備が入っていたら、そのまま残す（品質・強化の段階も）", () => {
    const loaded = migrateSave({
      version: 1,
      equipment: { weapon: { id: "wood_sword", quality: 3, plus: 4 }, armor: null },
    })!;
    expect(loaded.equipment.weapon).toEqual({ id: "wood_sword", quality: 3, plus: 4 });
    expect(loaded.equipment.armor).toEqual({ id: "cloth_clothes", quality: 1, plus: 0 });
  });

  it("版2 では、外した装備は空のまま。袋と失敗の回数も読む。知らない種類は捨て、職業に合わない武器は袋へ移す", () => {
    const loaded = migrateSave({
      version: 2,
      job: "swordsman",
      equipment: {
        weapon: { id: "apprentice_staff", quality: 1, plus: 0 },
        armor: null,
      },
      gear: [
        { id: "cloth_clothes", quality: 2, plus: 1 },
        { id: "nothing", quality: 1, plus: 0 },
        "x",
        { id: "apprentice_staff", quality: 99, plus: 99 },
      ],
      enhanceFails: 3.9,
    })!;
    // 剣士が杖を着けていた：杖は捨てずに袋へ移し、剣士の最初の武器を着ける。防具は外したまま
    expect(loaded.equipment).toEqual({ weapon: starterEquipment().weapon, armor: null });
    expect(loaded.gear).toEqual([
      { id: "cloth_clothes", quality: 2, plus: 1 },
      { id: "apprentice_staff", quality: EQUIP_MAX_QUALITY, plus: EQUIP_MAX_PLUS },
      { id: "apprentice_staff", quality: 1, plus: 0 },
    ]);
    expect(loaded.enhanceFails).toBe(3);
  });

  it("版2（生産のレベルはあるが、レシピ書の枠がない）を読み替える。生産レベルは残る", () => {
    const loaded = migrateSave({ version: 2, crafts: { smithing: { level: 5, exp: 9 } } })!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.crafts.smithing).toEqual({ level: 5, exp: 9 });
    expect(loaded.recipes).toEqual([]);
  });

  it("版3 のレシピ書は、知っているレシピだけ・重複なしで読む", () => {
    const loaded = migrateSave({ version: 3, recipes: ["copper_sword", "copper_sword", "nothing", 3] })!;
    expect(loaded.recipes).toEqual(["copper_sword"]);
    expect(migrateSave({ version: 3, recipes: "x" })!.recipes).toEqual([]);
  });

  it("版3（石碑の記録がない、公開中のデータ）は、王都の石碑だけを知っている形で読み、ほかは変えない", () => {
    const v3 = {
      version: 3,
      name: "公開中の人",
      job: "swordsman",
      jobs: { swordsman: { level: 6, exp: 40 }, mage: { level: 1, exp: 0 } },
      items: [{ item: "slime_jelly", count: 9 }],
      equipment: { weapon: { id: "copper_sword", quality: 3, plus: 2 }, armor: null },
      gear: [],
      enhanceFails: 1,
      crafts: { smithing: { level: 4, exp: 7 } },
      recipes: [],
    };
    const loaded = migrateSave(v3)!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.steles).toEqual(["capital"]);
    expect(loaded.jobs.swordsman).toEqual({ level: 6, exp: 40 });
    expect(loaded.equipment).toEqual({ weapon: { id: "copper_sword", quality: 3, plus: 2 }, armor: null });
    expect(loaded.crafts.smithing).toEqual({ level: 4, exp: 7 });
    expect(loaded.items).toEqual([{ item: "slime_jelly", count: 9 }]);
  });

  it("版4 の石碑の記録は、知っている石碑だけ・重複なしで読み、王都の石碑は必ず入る", () => {
    expect(migrateSave({ version: 4, steles: ["farm", "farm", "moon", 1] })!.steles).toEqual(["capital", "farm"]);
    expect(migrateSave({ version: 4, steles: "x" })!.steles).toEqual(["capital"]);
    expect(newPlayerSave("a").steles).toEqual(["capital"]);
  });

  it("魔道士の記録：職業ごとのレベル・経験値と、杖の装備をそのまま読む（保存して読み直しても同じ）", () => {
    const save = newPlayerSave("魔法使い");
    save.job = "mage";
    save.jobs.swordsman = { level: 7, exp: 21 };
    save.jobs.mage = { level: 3, exp: 5 };
    save.equipment.weapon = { id: "apprentice_staff", quality: 2, plus: 1 };
    save.gear = [{ id: "wood_sword", quality: 1, plus: 0 }];
    const loaded = migrateSave(JSON.parse(JSON.stringify(save)))!;
    expect(loaded).toEqual(save);
    expect(loaded.jobs.swordsman).toEqual({ level: 7, exp: 21 });
    expect(loaded.jobs.mage).toEqual({ level: 3, exp: 5 });
  });

  it("職業に合わない武器を着けた記録：外して袋に入れ、袋にその職業の武器があれば（一番強いものを）着ける", () => {
    const loaded = migrateSave({
      version: 4,
      job: "mage",
      equipment: { weapon: { id: "copper_sword", quality: 1, plus: 0 }, armor: { id: "leather_armor", quality: 1, plus: 0 } },
      gear: [
        { id: "apprentice_staff", quality: 1, plus: 0 },
        { id: "wood_sword", quality: 1, plus: 0 },
        { id: "apprentice_staff", quality: 3, plus: 2 },
      ],
    })!;
    expect(loaded.job).toBe("mage");
    // 強いほう（★3 +2）の杖を着け、剣は袋へ。防具は職業を問わないのでそのまま
    expect(loaded.equipment.weapon).toEqual({ id: "apprentice_staff", quality: 3, plus: 2 });
    expect(loaded.equipment.armor).toEqual({ id: "leather_armor", quality: 1, plus: 0 });
    expect(loaded.gear).toEqual([
      { id: "apprentice_staff", quality: 1, plus: 0 },
      { id: "wood_sword", quality: 1, plus: 0 },
      { id: "copper_sword", quality: 1, plus: 0 },
    ]);
    // 読み替えたものは、もう一度読んでも変わらない
    expect(migrateSave(JSON.parse(JSON.stringify(loaded)))).toEqual(loaded);
  });

  it("職業に合わない武器を着けた記録で、袋に杖がなければ最初の武器を渡す。袋がいっぱいでも装備は捨てない", () => {
    const gear = Array.from({ length: MAX_GEAR_BAG }, () => ({ id: "cloth_clothes", quality: 1, plus: 0 }));
    const loaded = migrateSave({
      version: 4,
      job: "mage",
      equipment: { weapon: { id: "tusk_sword", quality: 2, plus: 3 }, armor: null },
      gear,
    })!;
    expect(loaded.equipment).toEqual({ weapon: { id: "apprentice_staff", quality: 1, plus: 0 }, armor: null });
    expect(loaded.gear).toHaveLength(MAX_GEAR_BAG + 1);
    expect(loaded.gear[MAX_GEAR_BAG]).toEqual({ id: "tusk_sword", quality: 2, plus: 3 });
  });

  it("武器を外していた魔道士は、外したまま読む。枠違いの装備は捨てず袋へ移す", () => {
    const loaded = migrateSave({
      version: 4,
      job: "mage",
      equipment: { weapon: { id: "cloth_clothes", quality: 1, plus: 0 }, armor: null },
      gear: [{ id: "apprentice_staff", quality: 1, plus: 0 }],
    })!;
    expect(loaded.equipment).toEqual({ weapon: null, armor: null });
    expect(loaded.gear).toEqual([
      { id: "apprentice_staff", quality: 1, plus: 0 },
      { id: "cloth_clothes", quality: 1, plus: 0 },
    ]);
  });

  it("知らない職業は、剣士として読む。職業ごとの記録が欠けていてもはじめの値になる", () => {
    const loaded = migrateSave({ version: 4, job: "dragon", jobs: { mage: { level: 4, exp: 2 } } })!;
    expect(loaded.job).toBe("swordsman");
    expect(loaded.jobs.swordsman).toEqual({ level: 1, exp: 0 });
    expect(loaded.jobs.mage).toEqual({ level: 4, exp: 2 });
  });

  it("袋は上限を超えて読まない", () => {
    const gear = Array.from({ length: MAX_GEAR_BAG + 5 }, () => ({ id: "cloth_clothes", quality: 1, plus: 0 }));
    expect(migrateSave({ version: 2, gear })!.gear).toHaveLength(MAX_GEAR_BAG);
  });

  it("読めないもの・今より新しい版は読まない", () => {
    expect(migrateSave(null)).toBeNull();
    expect(migrateSave("text")).toBeNull();
    expect(migrateSave([])).toBeNull();
    expect(migrateSave({ version: SAVE_VERSION + 1 })).toBeNull();
  });
});

describe("名前と合言葉", () => {
  it("名前は前後の空白を除き、1〜12文字だけ使える", () => {
    expect(sanitizeName("  勇者  ")).toBe("勇者");
    expect(sanitizeName("あ".repeat(PLAYER_NAME_MAX))).toBe("あ".repeat(PLAYER_NAME_MAX));
    expect(sanitizeName("あ".repeat(PLAYER_NAME_MAX + 1))).toBeNull();
    expect(sanitizeName("   ")).toBeNull();
    expect(sanitizeName("改\n行")).toBeNull();
    expect(sanitizeName(12)).toBeNull();
  });

  it("はじめの名前は「冒険者」＋4桁の数字", () => {
    expect(defaultName(() => 0)).toBe("冒険者0000");
    expect(defaultName(() => 0.99999)).toBe("冒険者9999");
    expect(sanitizeName(defaultName())).not.toBeNull();
  });

  it("合言葉の形を確かめる", () => {
    expect(isSaveToken("A".repeat(32))).toBe(true);
    expect(isSaveToken("A".repeat(31))).toBe(false);
    expect(isSaveToken("A".repeat(31) + "!")).toBe(false);
    expect(isSaveToken(undefined)).toBe(false);
  });
});

describe("版5（ゴールド・宝箱・採取の記録）", () => {
  it("版4（公開中の形）を読むと、これまでの記録はそのままで、ゴールド 0・宝箱なし・待ち時間なしになる", () => {
    const v4 = newPlayerSave("旧版") as unknown as Record<string, unknown>;
    delete v4.gold;
    delete v4.chests;
    delete v4.cooldowns;
    v4.version = 4;
    v4.items = [{ item: "slime_jelly", count: 4 }];
    v4.steles = ["capital", "farm"];
    const loaded = migrateSave(JSON.parse(JSON.stringify(v4)))!;
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.name).toBe("旧版");
    expect(loaded.items).toEqual([{ item: "slime_jelly", count: 4 }]);
    expect(loaded.steles).toEqual(["capital", "farm"]);
    expect(loaded.gold).toBe(0);
    expect(loaded.chests).toEqual([]);
    expect(loaded.cooldowns).toEqual({});
    expect(migrateSave(JSON.parse(JSON.stringify(loaded)))).toEqual(loaded);
  });

  it("版0〜3 も、新しい欄が空の版5 として読める", () => {
    for (const version of [0, 1, 2, 3]) {
      const loaded = migrateSave({ version, level: 2, items: [] })!;
      expect(loaded.version).toBe(SAVE_VERSION);
      expect([loaded.gold, loaded.chests, loaded.cooldowns]).toEqual([0, [], {}]);
    }
  });

  it("ゴールド・宝箱・待ち時間は、おかしな値を直して読む", () => {
    const chest = POIS.find((p) => p.kind === "chest")!;
    const gather = POIS.find((p) => p.kind === "gather")!;
    const chestAsGather = POIS.find((p) => p.kind === "sight")!;
    const raw = {
      version: 5,
      gold: 1e12,
      chests: [chest.id, chest.id, "chest_1_1", gather.id, 7],
      cooldowns: { [gather.id]: 12345.9, [chest.id]: 99, [chestAsGather.id]: 5, nothing: 5, [POIS[10]!.id]: "x" },
    };
    const loaded = migrateSave(raw)!;
    expect(loaded.gold).toBe(MAX_GOLD);
    // 宝箱でないもの・知らない id は捨て、同じものは1つにする
    expect(loaded.chests).toEqual([chest.id]);
    // 待ち時間は、待ち時間のある場所のぶんだけ。数でないものは捨てる
    expect(loaded.cooldowns).toEqual({ [gather.id]: 12345 });
    expect(migrateSave({ version: 5, gold: -5 })!.gold).toBe(0);
    expect(migrateSave({ version: 5, gold: "9" })!.gold).toBe(0);
    expect(migrateSave({ version: 5, chests: "x", cooldowns: [] })!.chests).toEqual([]);
  });

  it("版5 の記録は、そのまま保存して読み直せる", () => {
    const save = newPlayerSave("宝探し");
    save.gold = 250;
    save.chests = [POIS.find((p) => p.kind === "chest")!.id];
    save.found = [...save.chests]; // 開けた宝箱は地図にも出る
    save.cooldowns = { [POIS.find((p) => p.kind === "mine")!.id]: 1_700_000_000_000 };
    expect(migrateSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
});
