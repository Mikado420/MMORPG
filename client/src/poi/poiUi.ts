import "./poi.css";
import { audio } from "../audio/audio";
import {
  FISH_LATENCY_SLACK_SEC,
  FISH_WINDOW_SEC,
  ITEM_NAMES,
  POIS,
  POI_USE_RANGE,
  RING_ORDER,
  RING_TABLET_TEXT,
  nearestPoi,
  type PoiDef,
  type PoiFailReason,
  type PoiResultMessage,
  type PoiStartedMessage,
  type PoiStateMessage,
} from "@mmorpg/shared";
import { isTyping } from "../input";
import type { PoiMeshes } from "./poiMeshes";
import type { ShopUi } from "./shopUi";

const FAIL_TEXT: Record<PoiFailReason, string> = {
  dead: "倒れている間は使えません。",
  far: "場所から離れています。",
  unknown: "ここでは何もできません。",
  cooldown: "まだ復活していません。",
  opened: "この宝箱はもう開けました。",
  busy: "ほかのことをしています。",
  no_session: "はじめからやり直してください。",
  too_fast: "うまくできませんでした。",
  expired: "時間がかかりすぎました。",
  missed: "逃げられた…",
  early: "早すぎた！魚が逃げた。",
  nothing: "何もなさそうだ。",
  bag: "持ちきれません。",
  sleeping: "祭壇は静まり返っている。守護神が眠っている…",
  locked: "宝箱は見えない。どこかに入口があるはずだ…",
};

const RING_ORDER_LENGTH = RING_ORDER.length;
const ACTION: Record<PoiDef["kind"], string> = { gather: "採取する", mine: "採掘する", fish: "釣りをする", chest: "宝箱を開ける", sight: "祈る" };
const WORK_TEXT = { gather: "採取しています…", mine: "採掘しています…" } as const;

/** 画面に出す・押せる場所（眺めるだけの見どころは出さない。休憩所は店、女神像は祈り、精霊の泉は水を飲む） */
// 聖域の祭壇は、守護神の戦いの場の入口（worldMode の「祭壇に触れる」）で扱う
const isActionable = (p: PoiDef): boolean => p.kind !== "sight" || p.look === "statue" || p.look === "rest" || p.look === "spring" || p.look === "pillar" || p.look === "tablet";

type Phase = "idle" | "waiting" | "working" | "fishing";

/**
 * 見どころ・採取・採掘・釣り・宝箱・祈りの画面：近くの場所のボタン（PC は F キー）、採取の進み具合、
 * 釣りの合図、手に入ったもののお知らせ。何が手に入るか・使ってよいかは server が決める
 */
export class PoiUi {
  /** server へ頼む */
  onUse: (poi: string) => void = () => {};
  onFinish: () => void = () => {};
  /** お知らせを出す */
  notify: (text: string, big?: boolean) => void = () => {};
  private prompt: HTMLButtonElement;
  private work: HTMLDivElement;
  private workText: HTMLDivElement;
  private workBar: HTMLDivElement;
  private fish: HTMLDivElement;
  private badge: HTMLDivElement;
  private touch = window.matchMedia("(pointer: coarse)").matches;
  private phase: Phase = "idle";
  private active: PoiDef | null = null;
  private here: PoiDef | null = null;
  /** 始めた・合図が出る・終わる時刻（performance.now のミリ秒） */
  private workStart = 0;
  private workEnd = 0;
  private signalAt = 0;
  private fishEnd = 0;
  private online = false;
  private opened = new Set<string>();
  /** 場所の id → また使えるようになる時刻（performance.now） */
  private readyAt = new Map<string, number>();
  private shownReady = new Map<string, boolean>();
  private blessUntil = 0;
  /** 古い石の環を解いたか（地下の宝箱が見えて、開けられる） */
  private ringSolved = false;

  constructor(
    private meshes: PoiMeshes,
    private shop: ShopUi,
  ) {
    this.prompt = document.createElement("button");
    this.prompt.id = "poi-prompt";
    this.prompt.className = `ui-btn ui-pill${this.touch ? " touch" : ""}`;
    this.prompt.hidden = true;
    this.work = document.createElement("div");
    this.work.id = "poi-work";
    this.work.hidden = true;
    this.work.innerHTML = `<div class="poi-text"></div><div class="poi-bar"><div></div></div>`;
    this.workText = this.work.querySelector(".poi-text")!;
    this.workBar = this.work.querySelector(".poi-bar > div")!;
    this.fish = document.createElement("div");
    this.fish.id = "poi-fish";
    this.fish.hidden = true;
    this.badge = document.createElement("div");
    this.badge.id = "bless-badge";
    this.badge.className = "ui-chip";
    this.badge.hidden = true;
    document.body.append(this.prompt, this.work, this.fish, this.badge);
    for (const el of [this.prompt, this.fish]) el.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.prompt.addEventListener("click", () => this.press());
    this.fish.addEventListener("pointerdown", () => this.fishTap());
    window.addEventListener("keydown", (e) => {
      if (e.code !== "KeyF" || e.repeat || isTyping(e)) return;
      if (this.phase === "fishing") this.fishTap();
      else if (this.here && !this.prompt.hidden && !this.prompt.disabled) this.press();
    });
  }

  setOnline(online: boolean): void {
    this.online = online;
    if (!online) {
      this.cancel();
      this.opened.clear();
      this.readyAt.clear();
      this.blessUntil = 0;
      this.ringSolved = false;
      this.meshes.setRing(false);
      for (const p of POIS) {
        this.meshes.setOpened(p.id, false);
        this.meshes.setReady(p.id, true);
      }
      this.shownReady.clear();
    }
  }

  /** 場所の記録が届いた（開けた宝箱・待ち時間・祈りの強化。時間は残りの秒数） */
  setState(msg: PoiStateMessage): void {
    const now = performance.now();
    this.opened = new Set(msg.opened);
    for (const p of POIS) if (p.kind === "chest") this.meshes.setOpened(p.id, this.opened.has(p.id));
    this.readyAt.clear();
    for (const [id, sec] of Object.entries(msg.cooldowns)) this.readyAt.set(id, now + sec * 1000);
    // 待ち時間のなくなった場所は、採れるものをまた見せる
    for (const [id, shown] of this.shownReady) {
      if (!shown && !this.readyAt.has(id)) {
        this.shownReady.set(id, true);
        this.meshes.setReady(id, true);
      }
    }
    this.blessUntil = msg.bless > 0 ? now + msg.bless * 1000 : 0;
    this.ringSolved = msg.ring;
    this.meshes.setRing(msg.ring);
  }

  /** 採取・採掘・釣りが始まった（始まらなかった） */
  showStarted(msg: PoiStartedMessage): void {
    const poi = this.active;
    if (this.phase !== "waiting" || !poi || poi.id !== msg.poi) return;
    if (!msg.ok) {
      this.end(FAIL_TEXT[msg.reason]);
      return;
    }
    const now = performance.now();
    this.workStart = now;
    if (msg.kind === "fish") {
      this.phase = "fishing";
      this.signalAt = now + msg.wait * 1000;
      this.fishEnd = this.signalAt + (FISH_WINDOW_SEC + FISH_LATENCY_SLACK_SEC) * 1000;
      this.fish.className = "";
      this.fish.textContent = "浮きを見つめている…";
      this.fish.hidden = false;
      return;
    }
    this.phase = "working";
    this.workEnd = now + msg.sec * 1000;
    this.workText.textContent = WORK_TEXT[msg.kind];
    this.workBar.style.width = "0";
    this.work.hidden = false;
  }

  /** 場所を使った結果 */
  showResult(msg: PoiResultMessage): void {
    this.hideAll();
    this.phase = "idle";
    this.active = null;
    if (!msg.ok) {
      audio.play("deny");
      this.notify(FAIL_TEXT[msg.reason]);
      return;
    }
    const parts = msg.items.map((i) => `${ITEM_NAMES[i.item]} ×${i.count}`);
    if (msg.gold > 0) parts.push(`${msg.gold} G`);
    if (msg.ring) {
      audio.play(msg.ring.state === "wrong" ? "deny" : msg.ring.state === "progress" ? "notice" : "doorOpen");
      if (msg.ring.state === "progress") this.notify(`石柱が青白く光った（${msg.ring.count}/${RING_ORDER_LENGTH}）`, true);
      else if (msg.ring.state === "wrong") this.notify("石柱の光が消えた… 順番が違ったようだ。最初から", true);
      else this.notify("ゴゴゴ…… 環の真ん中の蓋がずれ、地下への階段が現れた！", true);
      return;
    }
    audio.play(msg.kind === "chest" ? "chest" : msg.kind === "sight" ? "notice" : "material");
    if (msg.kind === "sight" && msg.mp !== undefined) this.notify("精霊の泉の水を飲んだ：MP が回復した", true);
    else if (msg.kind === "sight") this.notify("女神の加護：攻撃力アップ、受けるダメージ減", true);
    else if (msg.kind === "chest") this.notify(`宝箱：${parts.join("、") || "空だった"}`, true);
    else this.notify(`${parts.join("、")} を手に入れた`);
  }

  /** 毎フレーム呼ぶ（プレイヤーの位置） */
  update(x: number, z: number): void {
    const now = performance.now();
    this.updateReady(now);
    this.updateBadge(now);
    if (this.active && Math.hypot(this.active.x - x, this.active.z - z) > POI_USE_RANGE + 2) this.cancel();
    this.here = this.online ? nearestPoi(x, z, POI_USE_RANGE, isActionable) : null;
    this.updatePrompt(now);
    if (this.phase === "working") {
      const t = (now - this.workStart) / (this.workEnd - this.workStart);
      this.workBar.style.width = `${Math.min(100, Math.max(0, t * 100))}%`;
      if (now >= this.workEnd) {
        this.phase = "waiting";
        this.work.hidden = true;
        this.onFinish();
      }
    } else if (this.phase === "fishing") {
      if (now >= this.signalAt && this.fish.className !== "signal") {
        this.fish.className = "signal";
        this.fish.textContent = "いまだ！タップ！";
      }
      if (now > this.fishEnd) this.end("逃げられた…");
    }
  }

  private press(): void {
    const poi = this.here;
    if (!poi || this.phase !== "idle") return;
    if (poi.look === "rest") {
      this.shop.open("rest");
      return;
    }
    // 石碑は読むだけ（server は関係しない）
    if (poi.look === "tablet") {
      this.notify(RING_TABLET_TEXT, true);
      return;
    }
    this.active = poi;
    this.phase = "waiting";
    this.onUse(poi.id);
  }

  private fishTap(): void {
    if (this.phase !== "fishing") return;
    this.phase = "waiting";
    this.fish.hidden = true;
    this.onFinish();
  }

  private updatePrompt(now: number): void {
    const poi = this.here;
    const show = !!poi && this.phase === "idle" && !(poi.kind === "chest" && (this.opened.has(poi.id) || (poi.lock === "ring" && !this.ringSolved)));
    this.prompt.hidden = !show;
    if (!show || !poi) return;
    const left = Math.ceil(((this.readyAt.get(poi.id) ?? 0) - now) / 1000);
    const action = poi.look === "rest" ? "店を開く" : poi.look === "spring" ? "水を飲む" : poi.look === "altar" ? "祭壇に触れる" : poi.look === "pillar" ? "石柱に触れる" : poi.look === "tablet" ? "石碑を読む" : ACTION[poi.kind];
    this.prompt.disabled = left > 0;
    const label = left > 0 ? `${poi.name}（あと${left}秒）` : `${action}：${poi.name}`;
    this.prompt.textContent = this.touch ? label : `[F] ${label}`;
  }

  /** 待ち時間が終わった・始まった場所の見た目を切り替える */
  private updateReady(now: number): void {
    for (const [id, at] of this.readyAt) {
      const ready = now >= at;
      if (this.shownReady.get(id) !== ready) {
        this.shownReady.set(id, ready);
        this.meshes.setReady(id, ready);
      }
      if (ready) this.readyAt.delete(id);
    }
  }

  private updateBadge(now: number): void {
    const left = Math.ceil((this.blessUntil - now) / 1000);
    this.badge.hidden = left <= 0;
    if (left > 0) this.badge.textContent = `女神の加護 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  }

  /** 途中でやめる（離れた・つながりが切れた） */
  private cancel(): void {
    if (this.phase === "idle") return;
    this.end("");
  }

  private end(text: string): void {
    this.hideAll();
    this.phase = "idle";
    this.active = null;
    if (text) this.notify(text);
  }

  private hideAll(): void {
    this.work.hidden = true;
    this.fish.hidden = true;
  }
}
