import {
  DUNGEON_BOSS_NAMES,
  DUNGEON_IDS,
  FINDABLE_IDS,
  SHARD_REWARDS,
  WIND_SHARD_TOTAL,
  type DungeonId,
} from "@mmorpg/shared";

/** 記録をページの形に直す（見た目と別にして、文字だけ確かめられるように） */
export interface RecordView {
  bosses: readonly DungeonId[];
  /** 拾った風の欠片の数 */
  shards: number;
  /** もらったごほうび（10・20・30） */
  rewards: readonly number[];
  /** 見つけた場所の数（まだ分からないときは null） */
  found: number | null;
}

const row = (label: string, value: string, done = false): string =>
  `<div class="rec-row${done ? " done" : ""}"><span class="rec-label">${label}</span><span class="rec-value">${value}</span></div>`;

/** 記録タブの中身の文字（HTML） */
export function recordHtml(v: RecordView): string {
  const bosses = DUNGEON_IDS.map((d) => row(DUNGEON_BOSS_NAMES[d], v.bosses.includes(d) ? "倒した" : "—", v.bosses.includes(d))).join("");
  const rewards = SHARD_REWARDS.map((r) => {
    const got = v.rewards.includes(r.count);
    const ready = !got && v.shards >= r.count;
    return row(`${r.count}個：${r.text}`, got ? "もらった" : ready ? "受付でもらえる" : "—", got);
  }).join("");
  const found = v.found === null ? "—" : `${v.found} / ${FINDABLE_IDS.size}`;
  return `<div class="rec-col"><div class="menu-sec-title">倒したボス</div>${bosses}</div>` +
    `<div class="rec-col"><div class="menu-sec-title">風の欠片 ${v.shards} / ${WIND_SHARD_TOTAL}</div>${rewards}` +
    `<div class="rec-note">ごほうびは冒険者ギルドの受付（王都）で</div>` +
    `<div class="menu-sec-title">見つけた場所</div>${row("地図に載った場所", found)}</div>`;
}

/** メニューの「記録」のタブ：倒したボス・集めた風の欠片の数・見つけた場所の数 */
export class RecordPage {
  private view: RecordView = { bosses: [], shards: 0, rewards: [], found: null };

  constructor(private el: HTMLElement) {
    el.classList.add("record-page");
    this.render();
  }

  set(patch: Partial<RecordView>): void {
    this.view = { ...this.view, ...patch };
    this.render();
  }

  private render(): void {
    this.el.innerHTML = recordHtml(this.view);
  }
}
