import type { SkillNodeDef } from "@mmorpg/shared";

/** 技の種類。スキルのメニューとスキルのボタンの絵に使う */
export type SkillIconKind =
  | "slash" | "thrust" | "jump" | "guard" | "fire" | "water" | "wind" | "earth" | "light" | "heal" | "buff" | "trap" | "summon" | "shot" | "shadow" | "song" | "passive";

/** 絵の描き方（24×24）と属性の色 */
const ICONS: Record<SkillIconKind, { color: string; svg: string }> = {
  slash: { color: "#b5532a", svg: `<path d="M5 19L19 5M14 5h5v5" />` },
  thrust: { color: "#b5532a", svg: `<path d="M4 12h15M14 7l5 5-5 5M4 8h6M4 16h6" />` },
  jump: { color: "#b5532a", svg: `<path d="M12 20V6M7 11l5-5 5 5M6 20h12" />` },
  guard: { color: "#2f5f9e", svg: `<path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z" />` },
  fire: { color: "#d2431e", svg: `<path d="M12 3c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 1 2 2 3 1-2 1-5 1-8z" />` },
  water: { color: "#2a82c4", svg: `<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />` },
  wind: { color: "#3a9a6a", svg: `<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7" />` },
  earth: { color: "#8a6a2a", svg: `<path d="M3 19l6-11 4 6 3-4 5 9z" />` },
  light: { color: "#c9a227", svg: `<circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />` },
  heal: { color: "#3a9a5a", svg: `<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" />` },
  buff: { color: "#9a5ab0", svg: `<path d="M12 3l2.5 6 6.5.5-5 4.3 1.6 6.4L12 17l-5.6 3.2L8 13.8 3 9.5 9.5 9z" />` },
  trap: { color: "#6a6a5a", svg: `<path d="M3 18l3-8 3 5 3-8 3 8 3-5 3 8z" />` },
  summon: { color: "#5a6ac0", svg: `<circle cx="12" cy="12" r="8" /><path d="M12 4l3 8-3 8-3-8zM4 12h16" />` },
  shot: { color: "#7a6a3a", svg: `<path d="M3 21L20 4M20 4h-6M20 4v6M3 21l3-1M3 21l1-3" />` },
  shadow: { color: "#5a4a7a", svg: `<path d="M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z" />` },
  song: { color: "#a0507a", svg: `<path d="M9 17V5l10-2v12" /><circle cx="7" cy="17" r="2.5" /><circle cx="17" cy="15" r="2.5" />` },
  passive: { color: "#7a5a2a", svg: `<path d="M12 3l8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7z" /><path d="M9 12l2 2 4-4" />` },
};

/** スキルの id と名前から、絵の種類を選ぶ */
const RULES: readonly [SkillIconKind, RegExp][] = [
  ["fire", /flame|fire|火|炎/],
  ["water", /water|水/],
  ["wind", /gale|wind|疾風|風|旋風|whirl/],
  ["earth", /earth|地|岩/],
  ["light", /light|光|聖|purify|浄化/],
  ["heal", /heal|回復|癒|慈愛|mercy/],
  ["song", /song|歌|旋律|discord|音|dance|円舞|instrument|resonance|chain/],
  ["summon", /spirit|精霊|summon/],
  ["trap", /trap|罠/],
  ["shot", /shot|arrow|射|撃ち|bolt|火球|lance/],
  ["shadow", /stealth|shadow|隠密|影|poison|毒/],
  ["guard", /provoke|parry|guard|挑発|受け流|守|iron|鉄壁|unyield|不屈/],
  ["jump", /jump|leap|跳|charge|溜め/],
  ["thrust", /thrust|踏み込/],
  ["buff", /surge|blood|昂|bless|祝福|mana_cycle|魔力循環/],
  ["slash", /slash|斬|薙|兜割|skullsplit|sweep/],
];

export function skillIconKind(node: Pick<SkillNodeDef, "id" | "name" | "kind">): SkillIconKind {
  if (node.kind === "passive") return "passive";
  const key = `${node.id} ${node.name}`;
  return RULES.find(([, re]) => re.test(key))?.[0] ?? "slash";
}

/** スキルの絵（属性の色の線で描いた SVG） */
export function skillIconHtml(node: Pick<SkillNodeDef, "id" | "name" | "kind">): string {
  const { color, svg } = ICONS[skillIconKind(node)];
  return `<svg viewBox="0 0 24 24" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${svg}</svg>`;
}
