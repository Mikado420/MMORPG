import { DUNGEON_BOSS_NAMES, MIDBOSS_DUNGEONS, type CaveLeaveFailReason, type DungeonId } from "@mmorpg/shared";

/** 出られなかった理由の表示 */
export const LEAVE_FAIL: Record<CaveLeaveFailReason, string> = {
  dead: "倒れている間は出られません",
  far: "出口から離れています",
};

/** ダンジョンの中で出す言葉 */
export interface DungeonText {
  todo: string;
  chest: string;
  done: string;
  clearNotice: string;
  respawn: string;
  exit: string;
  gate: [string, string];
  leaving: string;
}

/** ダンジョンごとの表示の言葉 */
export const DUNGEON_TEXT: Record<DungeonId, DungeonText> = {
  d1: {
    todo: "ゴブリンの洞窟：最奥のゴブリンロードを倒そう",
    chest: "ゴブリンの洞窟：クリア！ 最奥の宝箱を開けよう",
    done: "ゴブリンの洞窟：クリア！ 帰り道の光か出口から外へ",
    clearNotice: "ゴブリンロードを倒した！ 最奥に宝箱が現れた",
    respawn: "洞窟の入口の広間",
    exit: "出口",
    gate: ["洞窟を出る", "外に出る"],
    leaving: "洞窟の外へ出ます…",
  },
  d2: {
    todo: "湖底の遺跡：床のスイッチで扉を開け、最奥の遺跡の番人を倒そう",
    chest: "湖底の遺跡：クリア！ 最奥の宝箱を開けよう",
    done: "湖底の遺跡：クリア！ 帰り道の光か舟で湖畔の村へ",
    clearNotice: "遺跡の番人を倒した！ 最奥に宝箱が現れた",
    respawn: "小島の舟着き場",
    exit: "舟（湖畔の村へ）",
    gate: ["舟で湖畔の村へ戻る", "村へ戻る"],
    leaving: "舟で湖畔の村へ戻ります…",
  },
  d3: {
    todo: "古樹の根の迷宮：入り組んだ根の道を抜け、最奥のマッシドキングを倒そう（毒にはアンチドート）",
    chest: "古樹の根の迷宮：クリア！ 最奥の宝箱を開けよう",
    done: "古樹の根の迷宮：クリア！ 帰り道の光か入口から外へ",
    clearNotice: "マッシドキングを倒した！ 最奥に宝箱が現れた",
    respawn: "根の迷宮の入口の間",
    exit: "出口（古樹の根元へ）",
    gate: ["迷宮を出る", "外に出る"],
    leaving: "古樹の根元へ出ます…",
  },
  d5: {
    todo: "草原の小さな洞穴：奥の宝箱をめざそう（草原の敵が少しいる）",
    chest: "草原の小さな洞穴：奥の宝箱を開けよう",
    done: "草原の小さな洞穴：宝箱を開けた！ 帰り道の光か出口から外へ",
    clearNotice: "",
    respawn: "洞穴の入口の広間",
    exit: "出口",
    gate: ["洞穴を出る", "外に出る"],
    leaving: "洞穴の外へ出ます…",
  },
  d4: {
    todo: "守護神の聖域：大樹の守護神を鎮めよう（角が光ったら柱の陰へ。蔦はスペース・振りほどくボタンの連打）",
    chest: "守護神の聖域：クリア！ 広場の奥の宝箱を開けよう",
    done: "守護神の聖域：クリア！ 帰り道の光か出口から祭壇へ",
    clearNotice: "大樹の守護神を鎮めた！ 広場の奥に宝箱が現れた",
    respawn: "祭壇の間",
    exit: "出口（聖域の祭壇へ）",
    gate: ["祭壇へ戻る", "外に出る"],
    leaving: "聖域の祭壇へ戻ります…",
  },
};

/** 中ボスを倒した記録の表示（例：「中ボスの記録 2/3：ゴブリンロード・マッシドキング」） */
export function bossRecordText(bosses: readonly DungeonId[]): string {
  if (bosses.includes("d4")) return "大樹の守護神を倒した記録が残った。王都の港の船頭に話しかけてみよう";
  const names = MIDBOSS_DUNGEONS.filter((d) => bosses.includes(d)).map((d) => DUNGEON_BOSS_NAMES[d]);
  return `中ボスの記録 ${names.length}/${MIDBOSS_DUNGEONS.length}：${names.join("・")}`;
}
