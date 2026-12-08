import { MAP_PLACES } from "@mmorpg/shared";
import { MAP_COLORS, WORLD_MAP } from "./mapConfig";
import { drawMark } from "./mapMarks";
import { worldToMapPx, MAP_IMAGE_PX } from "./mapImage";
import type { MapData } from "./mapData";

/** 洞窟の中など、大きな地図が使えない場所での案内 */
const NO_MAP_TEXT = "ここでは地図は使えません";

/**
 * メニューの「地図」のタブ：大陸全体の絵に、町・石碑と、見つけた場所を出す。
 * 右には見つけた場所の名前の一覧（見つけた数 / 全部の数）。見つけていない場所は名前も位置も出さない
 */
export class WorldMapPage {
  private canvas = document.createElement("canvas");
  private list = document.createElement("div");
  private count = document.createElement("div");
  private ctx = this.canvas.getContext("2d")!;
  private self = { x: 0, z: 0, facing: 0 };

  constructor(page: HTMLElement, private data: MapData | null) {
    page.classList.add("map-page");
    if (!data) {
      page.classList.add("soon-page");
      page.innerHTML = `<p class="menu-hint">${NO_MAP_TEXT}</p>`;
      return;
    }
    this.canvas.width = this.canvas.height = WORLD_MAP.canvasPx;
    this.canvas.className = "map-canvas";
    const side = document.createElement("div");
    side.className = "map-side";
    this.count.className = "map-count ui-title";
    this.list.className = "map-list";
    side.append(this.count, this.list);
    page.append(this.canvas, side);
  }

  /** 自分の位置と向き（毎フレーム呼んでよい） */
  setSelf(x: number, z: number, facing: number): void {
    this.self = { x, z, facing };
  }

  /** タブが開かれたとき（見つけた場所が増えたあとも）絵と一覧を描きなおす */
  refresh(): void {
    if (!this.data) return;
    const { ctx } = this;
    const size = WORLD_MAP.canvasPx;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.data.image, 0, 0, MAP_IMAGE_PX, MAP_IMAGE_PX, 0, 0, size, size);
    const k = size / MAP_IMAGE_PX;
    const places = this.data.places();
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const p of places) {
      const { px, py } = worldToMapPx(p.x, p.z);
      const x = px * k;
      const y = py * k;
      drawMark(ctx, p.kind, x, y, WORLD_MAP.markPx);
      const town = p.kind === "town";
      ctx.font = `${town ? "bold " : ""}${town ? WORLD_MAP.townFontPx : WORLD_MAP.fontPx}px serif`;
      // 右の端に近い名前は、しるしの左に書く
      const left = x > size * 0.7;
      ctx.textAlign = left ? "right" : "left";
      const tx = x + (left ? -1 : 1) * (WORLD_MAP.markPx + 5);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(20, 12, 6, 0.85)";
      ctx.strokeText(p.name, tx, y);
      ctx.fillStyle = town ? MAP_COLORS.town : "#FFFFFF";
      ctx.fillText(p.name, tx, y);
    }
    // 自分の矢印
    const me = worldToMapPx(this.self.x, this.self.z);
    ctx.save();
    ctx.translate(me.px * k, me.py * k);
    ctx.rotate(this.self.facing);
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 11);
    ctx.lineTo(0, 6);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fillStyle = MAP_COLORS.self;
    ctx.strokeStyle = MAP_COLORS.outline;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    // 一覧：町と、見つけた場所だけ（見つけていない場所の名前は出さない）
    const findable = MAP_PLACES.filter((p) => !p.always).length;
    this.count.textContent = `見つけた場所 ${this.data.foundCount} / ${findable}`;
    this.list.replaceChildren(
      ...places.map((p) => {
        const row = document.createElement("div");
        row.className = `map-row ${p.kind}`;
        row.textContent = p.name;
        return row;
      }),
    );
  }
}
