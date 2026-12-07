import type { SightLook } from "@mmorpg/shared";
import type { Parts } from "../town/parts";

// 古樹の森の小さな見どころ（木こりの野営地・狩人の小屋・北の岬・精霊の泉）の形。足元が原点、前が +z

/** 森の見どころなら部品を足して true（ほかの見どころは false） */
export function buildForestSight(look: SightLook, p: Parts, glow: Parts): boolean {
  switch (look) {
    case "lumber":
      // 木こりの野営地：三角の天幕2つ、たき火、丸太の山、切り株に刺さった斧
      for (const [x, z, r] of [[-3.5, -1.5, 0.4], [3, -2.5, -0.5]] as const) {
        const tent = p.cyl("#B8A47A", 0, 3.6, 2.6, x, 1.3, z, 3);
        tent.rotation.y = r;
      }
      for (let k = 0; k < 4; k++) p.box("#6E4C2E", 0.35, 0.35, 1.2, Math.cos(k * 1.57) * 0.5, 0.18, Math.sin(k * 1.57) * 0.5, k * 0.8);
      glow.cyl("#FFB347", 0, 0.9, 1.1, 0, 0.6, 0, 5);
      for (let k = 0; k < 5; k++) p.cyl("#8A6440", 0.6, 0.6, 3.2, 4.5, 0.3 + (k % 3) * 0.55, 2 + Math.floor(k / 3) * 0.6 - (k % 3) * 0.1, 7).rotation.x = Math.PI / 2;
      p.cyl("#9A7A54", 1.1, 1.2, 0.7, -2.5, 0.35, 3, 8);
      p.box("#6B4A2A", 0.1, 1, 0.1, -2.5, 1.1, 3, 0, 0.3);
      p.box("#B8BCC0", 0.5, 0.3, 0.06, -2.35, 0.8, 3, 0, 0.3);
      return true;
    case "hunter":
      // 狩人の小屋：小さな丸太小屋、壁に干した毛皮、鹿の角の飾り、干し肉の棚
      p.box("#6E4C2E", 5, 2.8, 4.2, 0, 1.4, 0);
      p.roof("#5A4632", 5, 4.2, 2, 2.8, 1.2);
      p.box("#3A2618", 0.9, 1.8, 0.1, -1, 0.9, 2.12);
      p.box("#B89A70", 1.4, 1, 0.08, 1.2, 1.7, 2.15);
      p.box("#9A7A5A", 1.1, 0.8, 0.08, 1.2, 0.85, 2.15);
      for (const s of [-1, 1]) p.cyl("#E8DCC0", 0.06, 0.12, 1, s * 0.45, 3.4, 2.2, 5).rotation.z = s * 0.7;
      for (const s of [-1, 1]) p.box("#6B4A2A", 0.15, 1.8, 0.15, 3.6, 0.9, s * 1.1);
      p.box("#6B4A2A", 0.12, 0.12, 2.4, 3.6, 1.75, 0);
      for (const k of [-0.7, 0, 0.7]) p.box("#8A3A2A", 0.15, 0.5, 0.25, 3.6, 1.4, k);
      return true;
    case "cape":
      // 北の岬：海を見下ろす石積みの塚と、風に揺れる古い旗、腰かける石
      p.cyl("#8A8478", 1.6, 3, 1.6, 0, 0.8, 0, 7);
      p.cyl("#9A968C", 0.8, 1.6, 1.2, 0, 2.1, 0, 7);
      p.cyl("#6B4A2A", 0.12, 0.15, 4.5, 0, 4.4, 0, 5);
      p.box("#3A6AA8", 1.6, 0.9, 0.06, 0.85, 5.9, 0, 0, 0.1);
      p.box("#9A968C", 1.6, 0.5, 0.8, 2.6, 0.25, 1.4, 0.4);
      return true;
    case "spring":
      // 精霊の泉：石に囲まれた澄んだ泉（光る水面）と、浮かぶ光の粒
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        p.sphere(i % 2 ? "#8A8E84" : "#7A8274", 1.1, Math.cos(a) * 3, 0.3, Math.sin(a) * 3, 0.6);
      }
      p.cyl("#4E6A5A", 5.6, 5.2, 0.3, 0, 0.05, 0, 16);
      glow.cyl("#8AF0F0", 5, 5, 0.12, 0, 0.28, 0, 16);
      p.sphere("#6E9A5A", 1.4, -2.2, 0.5, -2.6, 0.5);
      for (const [x, y, z] of [[0.5, 1.4, 0.4], [-0.8, 2, -0.3], [0.2, 2.6, -0.9], [1.2, 1.9, -0.6], [-0.4, 1.2, 1]] as const) {
        glow.sphere("#E0FFF8", 0.2, x, y, z);
      }
      return true;
    default:
      return false;
  }
}
