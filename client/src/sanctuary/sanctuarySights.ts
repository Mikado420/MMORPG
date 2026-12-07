import type { SightLook } from "@mmorpg/shared";
import type { Parts } from "../town/parts";
import { ALTAR_LOOK as A } from "./sanctuaryConfig";

// 守護獣の聖域の見どころ（祭壇）の形。足元が原点、前が +z

/** 聖域の見どころなら部品を足して true（ほかの見どころは false） */
export function buildSanctuarySight(look: SightLook, p: Parts, glow: Parts): boolean {
  if (look !== "altar") return false;
  // 祭壇：丸い石の台座に、四方の石柱と、真ん中の祭壇石。苔と、青緑に光る結晶と、守護獣の角の形の光
  p.cyl(A.stoneDark, 9, 10, 0.5, 0, 0.25, 0, 16);
  p.cyl(A.stone, 7, 8, 0.4, 0, 0.7, 0, 16);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    const x = Math.cos(a) * 4.8;
    const z = Math.sin(a) * 4.8;
    p.cyl(A.stone, 0.9, 1.3, 4.6, x, 3, z, 6);
    p.sphere(A.moss, 1.3, x, 5.3, z, 0.5);
    glow.cyl(A.glow, 0, 0.5, 1.2, x, 5.9, z, 5);
  }
  p.box(A.stone, 3.2, 1.6, 2.2, 0, 1.7, 0);
  p.box(A.stoneDark, 3.6, 0.3, 2.6, 0, 0.95, 0);
  p.sphere(A.moss, 2.2, -0.6, 2.5, 0.2, 0.3);
  // 祭壇石の上に浮かぶ、鹿の角の形の光（二本の枝）
  for (const s of [-1, 1]) {
    glow.cyl(A.glow, 0.05, 0.14, 2.2, s * 0.55, 3.9, 0, 5).rotation.z = -s * 0.35;
    glow.cyl(A.glow, 0.04, 0.1, 1.2, s * 1.0, 4.3, 0, 5).rotation.z = -s * 0.9;
  }
  glow.sphere(A.glow, 0.5, 0, 3.0, 0);
  return true;
}
