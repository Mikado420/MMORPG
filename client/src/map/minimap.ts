import { MINIMAP, MAP_COLORS } from "./mapConfig";
import { drawMark } from "./mapMarks";
import { MAP_PX_PER_M, worldToMapPx } from "./mapImage";
import type { MapData } from "./mapData";

/** 点にして出すもの（x・z は m） */
export interface DotSource {
  /** 近くの敵 */
  enemies(): Iterable<{ x: number; z: number }>;
  /** ほかのプレイヤー */
  players(): Iterable<{ x: number; z: number }>;
}

/**
 * 画面の右上の丸いミニマップ。北が上で、自分は真ん中の矢印。
 * 敵（赤）とほかのプレイヤー（青）は、近く（dotRangeM 以内）だけ点で出す。タップで onTap
 */
export class Minimap {
  private el = document.createElement("div");
  private canvas = document.createElement("canvas");
  private ctx: CanvasRenderingContext2D;
  private left = 0;
  /** タップされたとき（メニューの地図のタブを開く） */
  onTap: () => void = () => {};

  constructor(private data: MapData, private dots: DotSource) {
    this.el.id = "minimap";
    this.el.title = "タップで地図";
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(MINIMAP.size * dpr);
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.scale(dpr, dpr);
    this.el.appendChild(this.canvas);
    for (const [c, cls] of [["北", "n"], ["東", "e"], ["南", "s"], ["西", "w"]] as const) {
      const s = document.createElement("span");
      s.className = `mm-dir ${cls}`;
      s.textContent = c;
      this.el.appendChild(s);
    }
    this.el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onTap();
    });
    document.body.appendChild(this.el);
  }

  /** 毎フレーム呼んでよい（間引いて描く）。facing はキャラの向き（北＝0、東＝π/2） */
  update(dt: number, x: number, z: number, facing: number): void {
    this.left -= dt;
    if (this.left > 0) return;
    this.left = MINIMAP.redrawSec;
    const { ctx } = this;
    const size = MINIMAP.size;
    const half = size / 2;
    const ppm = size / MINIMAP.viewM; // 画面の 1m あたりの px
    ctx.save();
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(half, half, half, 0, Math.PI * 2);
    ctx.clip();
    // 地形：自分を真ん中にして、元の絵の一部を切り出す
    const { px, py } = worldToMapPx(x, z);
    const src = MINIMAP.viewM * MAP_PX_PER_M;
    ctx.fillStyle = MAP_COLORS.sea;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(this.data.image, px - src / 2, py - src / 2, src, src, 0, 0, size, size);
    const toScreen = (wx: number, wz: number) => ({ sx: half + (wx - x) * ppm, sy: half - (wz - z) * ppm });
    // 場所のしるし（見える範囲の中だけ）
    for (const p of this.data.places()) {
      const { sx, sy } = toScreen(p.x, p.z);
      if (Math.hypot(sx - half, sy - half) < half - 3) drawMark(ctx, p.kind, sx, sy, MINIMAP.markPx);
    }
    this.drawDots(this.dots.enemies(), MAP_COLORS.enemy, x, z, toScreen);
    this.drawDots(this.dots.players(), MAP_COLORS.player, x, z, toScreen);
    // 自分の矢印
    ctx.translate(half, half);
    ctx.rotate(facing);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = MAP_COLORS.self;
    ctx.strokeStyle = MAP_COLORS.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  private drawDots(list: Iterable<{ x: number; z: number }>, color: string, x: number, z: number, toScreen: (x: number, z: number) => { sx: number; sy: number }): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.strokeStyle = MAP_COLORS.outline;
    ctx.lineWidth = 1;
    for (const d of list) {
      if (Math.hypot(d.x - x, d.z - z) > MINIMAP.dotRangeM) continue;
      const { sx, sy } = toScreen(d.x, d.z);
      ctx.beginPath();
      ctx.arc(sx, sy, MINIMAP.dotPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
    }
  }
}
