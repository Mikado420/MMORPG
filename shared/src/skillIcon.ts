import type { SkillNodeDef } from "./skillTrees.js";

/** 技の種類。スキルのメニューとスキルのボタンの絵に使う */
export type SkillIconKind =
  | "slash" | "thrust" | "jump" | "guard" | "fire" | "water" | "wind" | "earth" | "light" | "heal" | "buff" | "trap" | "summon" | "shot" | "shadow" | "song" | "passive";

/** スキルの id と名前から、絵の種類を選ぶ */
const RULES: readonly [SkillIconKind, RegExp][] = [
  ["fire", /flame|fire|火|炎/],
  ["water", /water|水/],
  ["wind", /gale|wind|疾風|風|旋風|whirl/],
  ["earth", /earth|地|岩/],
  ["light", /light|光|聖|purify|浄化/],
  ["heal", /heal|回復|癒|慈愛|mercy/],
  ["song", /song|歌|旋律|discord|音|dance|円舞|instrument|resonance|chain|曲/],
  ["summon", /spirit|精霊|summon/],
  ["trap", /trap|罠/],
  ["shot", /shot|arrow|射|撃ち|bolt|火球|lance|弾/],
  ["shadow", /stealth|shadow|隠密|影|poison|毒/],
  ["guard", /provoke|parry|guard|挑発|受け流|守|iron|鉄壁|unyield|不屈/],
  ["jump", /jump|leap|跳|charge|溜め|移動|回り込/],
  ["thrust", /thrust|踏み込/],
  ["buff", /surge|blood|昂|bless|祝福|mana_cycle|魔力循環/],
  ["slash", /slash|斬|薙|兜割|skullsplit|sweep/],
];

/** 絵の種類が決まっていないスキルは undefined（テストで、すべてのスキルが決まっていることを確かめる） */
export function matchSkillIconKind(node: Pick<SkillNodeDef, "id" | "name" | "kind">): SkillIconKind | undefined {
  if (node.kind === "passive") return "passive";
  const key = `${node.id} ${node.name}`;
  return RULES.find(([, re]) => re.test(key))?.[0];
}

export function skillIconKind(node: Pick<SkillNodeDef, "id" | "name" | "kind">): SkillIconKind {
  return matchSkillIconKind(node) ?? "slash";
}

