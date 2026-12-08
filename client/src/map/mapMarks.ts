import type { MapPlaceKind } from "@mmorpg/shared";
import { MAP_COLORS } from "./mapConfig";

/** 場所のしるしを (x, y) に描く（size は大きさ。町は金のひし形、見どころは星、宝箱は四角、洞穴は暗い半円） */
export function drawMark(ctx: CanvasRenderingContext2D, kind: MapPlaceKind, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = Math.max(1, size * 0.28);
  ctx.strokeStyle = MAP_COLORS.outline;
  ctx.fillStyle = MAP_COLORS[kind];
  ctx.beginPath();
  if (kind === "town") {
    const s = size * 1.3;
    ctx.moveTo(0, -s);
    ctx.lineTo(s, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s, 0);
  } else if (kind === "sight") {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size * 1.2 : size * 0.5;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  } else if (kind === "chest") {
    ctx.rect(-size * 0.9, -size * 0.65, size * 1.8, size * 1.3);
  } else {
    ctx.arc(0, size * 0.6, size, Math.PI, 0);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}
