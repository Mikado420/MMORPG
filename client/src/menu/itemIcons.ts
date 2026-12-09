import { parseDishItem, parsePotionItem, type ItemId } from "@mmorpg/shared";

/** アイテムの絵の種類 */
type Kind = "potion" | "dish" | "leaf" | "ore" | "meat" | "fish" | "cloth" | "feather" | "fang" | "coin" | "bag";

const KEYWORDS: readonly [Kind, RegExp][] = [
  ["coin", /coin/],
  ["leaf", /herb|moss|fruit|flower|spore|bark/],
  ["fish", /fish|catfish|frog|shell/],
  ["meat", /meat/],
  ["feather", /feather/],
  ["fang", /fang|tusk|horn|bone|arrowhead|rusty_sword/],
  ["cloth", /fur|hide|pelt|cloth|straw|scale|jelly|dust|whisker/],
  ["ore", /ore|iron|stone|salt|core|shard|essence/],
];

function kindOf(item: ItemId): Kind {
  if (parseDishItem(item) || parsePotionItem(item)) return parseDishItem(item) ? "dish" : "potion";
  if (item === "potion" || item === "antidote" || item === "mp_potion" || item === "hi_potion") return "potion";
  return KEYWORDS.find(([, re]) => re.test(item))?.[0] ?? "bag";
}

/** 種類ごとの絵（24×24 の SVG の中身）と色 */
const ICONS: Record<Kind, { color: string; svg: string; text: string }> = {
  potion: { color: "#c0392b", text: "飲んで体力などを戻す薬。", svg: `<path d="M9 3h6v4l4 9a4 4 0 0 1-4 5H9a4 4 0 0 1-4-5l4-9z M9 3h6" /><path d="M7 15h10" />` },
  dish: { color: "#b9772b", text: "料理。食べると一定時間、体が強くなる。", svg: `<path d="M3 12h18a9 8 0 0 1-18 0z" /><path d="M8 8q1-3 0-5M13 8q1-3 0-5" />` },
  leaf: { color: "#3f8f3a", text: "採れる素材。調合や料理に使う。", svg: `<path d="M5 20C5 9 11 4 20 4c0 9-5 15-15 16z" /><path d="M5 20L14 11" />` },
  ore: { color: "#5b7fa8", text: "鉱石や石の素材。鍛冶などに使う。", svg: `<path d="M12 3l8 6-3 11H7L4 9z" /><path d="M4 9h16M12 3l-2 17M12 3l2 17" />` },
  meat: { color: "#b24a3a", text: "肉の素材。料理に使う。", svg: `<path d="M5 14a7 6 0 0 1 12-5c3 3 0 9-6 9-4 0-6-2-6-4z" /><circle cx="15" cy="10" r="1.5" />` },
  fish: { color: "#3f86b8", text: "水辺の素材。料理に使う。", svg: `<path d="M3 12q5-7 12-3l6-4v14l-6-4q-7 4-12-3z" /><circle cx="8" cy="11" r="1" />` },
  cloth: { color: "#8a6b4a", text: "皮や布などの素材。防具づくりなどに使う。", svg: `<path d="M5 5h14l-2 14H7z" /><path d="M8 9h8M9 13h6" />` },
  feather: { color: "#7a6bb8", text: "羽根の素材。矢や飾りに使う。", svg: `<path d="M20 4C10 4 6 10 6 16l-2 4 4-2c6 0 12-4 12-14z" /><path d="M6 16L16 8" />` },
  fang: { color: "#9a8f7a", text: "牙や骨などの素材。装備づくりに使う。", svg: `<path d="M6 4c8 0 13 5 13 13-8 0-13-5-13-13z" /><path d="M6 4L19 17" />` },
  coin: { color: "#c9a227", text: "アンティークコイン。店で売れる。", svg: `<circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" />` },
  bag: { color: "#8a7a5a", text: "素材。", svg: `<path d="M8 6h8l3 14H5z" /><path d="M9 6q3-4 6 0" />` },
};

/** 持ち物の格子に出す、アイテムの絵（CSS の色と SVG を、コードで描く） */
export function itemIconHtml(item: ItemId): string {
  const { color, svg } = ICONS[kindOf(item)];
  return `<svg viewBox="0 0 24 24" fill="${color}" fill-opacity="0.35" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${svg}</svg>`;
}

/** アイテムの一言の説明 */
export function itemText(item: ItemId): string {
  return ICONS[kindOf(item)].text;
}
