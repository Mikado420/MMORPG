import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { NpcDef } from "@mmorpg/shared";
import { Parts, pick } from "./parts";

/** 町の人の服・髪の色（id から決める） */
const CLOTHES = ["#C9683F", "#4F8F6A", "#B8A040", "#7A6AB8", "#C85A8A", "#4F86B8"];
const HAIR = ["#4A3220", "#C8A050", "#2A2A30", "#8A4A2A", "#D8D0C0"];
const SKIN = "#F0C8A0";

function hash(s: string): number {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** 役割ごとの服（体の色・服のふちの色・髪） */
function palette(npc: NpcDef): { robe: string; trim: string; hair: string } {
  const h = hash(npc.id);
  switch (npc.role) {
    case "receptionist": return { robe: "#2F5FB8", trim: "#F2E6C0", hair: "#7A4A2A" };
    case "smith": return { robe: "#7A5A3A", trim: "#2E2E34", hair: "#3A2A20" };
    case "priest": return { robe: "#F4F2EA", trim: "#E8C85A", hair: "#D8D0C0" };
    case "merchant": return { robe: "#B8553A", trim: "#F2E6C0", hair: "#5A3A22" };
    case "fisher": return { robe: "#3E6A7A", trim: "#E8D8A8", hair: "#3A2A20" };
    case "boatman": return { robe: "#5A4A3A", trim: "#C8B890", hair: "#8A8478" };
    case "herbalist": return { robe: "#4E7A3E", trim: "#E8E0B0", hair: "#B87A3A" };
    case "alchemist": return { robe: "#5A3E6E", trim: "#D8C070", hair: "#C8C4CC" };
    default: return { robe: pick(CLOTHES, h), trim: "#F4F0E0", hair: pick(HAIR, h >> 3) };
  }
}

/** 町の人の簡易な形（胴・頭・腕）。足元が y=0、前が +z。役割ごとに道具や帽子を足して見分ける */
export function createNpcMesh(scene: Scene, npc: NpcDef): Mesh {
  const c = palette(npc);
  const child = npc.id === "citizen4";
  const p = new Parts(scene);
  const s = child ? 0.75 : 1;
  p.cyl(c.robe, 0.8 * s, 1.2 * s, 1.5 * s, 0, 0.75 * s, 0, 10);
  p.cyl(c.trim, 0.84 * s, 0.84 * s, 0.22, 0, 1.0 * s, 0, 10);
  p.box(c.robe, 0.28, 0.9 * s, 0.28, -0.55 * s, 1.15 * s, 0.05, 0, -0.15);
  p.box(c.robe, 0.28, 0.9 * s, 0.28, 0.55 * s, 1.15 * s, 0.05, 0, 0.15);
  p.sphere(SKIN, 0.62 * s, 0, 1.78 * s, 0);
  p.sphere(c.hair, 0.68 * s, 0, 1.86 * s, -0.04, 0.75);
  p.box("#2A2A30", 0.08, 0.08, 0.05, -0.12 * s, 1.8 * s, 0.29 * s);
  p.box("#2A2A30", 0.08, 0.08, 0.05, 0.12 * s, 1.8 * s, 0.29 * s);
  if (npc.role === "smith") {
    p.box("#3A2A22", 0.7, 0.9, 0.12, 0, 1.0, 0.45); // 前掛け
    p.box("#6B4426", 0.1, 1.1, 0.1, 0.75, 1.0, 0.35); // ハンマーの柄
    p.box("#3A3D44", 0.5, 0.28, 0.28, 0.75, 1.6, 0.35);
    p.box(c.hair, 0.56, 0.4, 0.2, 0, 1.55, 0.3); // ひげ
  } else if (npc.role === "priest") {
    p.cyl(c.trim, 0, 0.8, 0.9, 0, 2.45, 0, 8); // 高い帽子
    p.cyl("#FFFFFF", 0.1, 0.1, 2.6, -0.8, 1.3, 0.1, 6); // 杖
    p.sphere("#BFE8FF", 0.3, -0.8, 2.7, 0.1);
  } else if (npc.role === "merchant") {
    p.box("#E8C85A", 0.6, 0.5, 0.35, 0, 1.0, -0.55); // 背中の荷袋
    p.sphere("#FFD84A", 0.3, 0.3, 1.2, 0.5); // 金貨の袋
    p.cyl("#F2E6C0", 0.5, 0.8, 0.35, 0, 2.1, 0, 10); // ターバン
  } else if (npc.role === "fisher") {
    p.cyl("#D8C890", 1.1, 1.2, 0.1, 0, 2.08, 0, 10); // 麦わら帽子
    p.cyl("#D8C890", 0.5, 0.6, 0.3, 0, 2.2, 0, 10);
    p.cyl("#6B4A2A", 0.05, 0.08, 2.6, 0.75, 1.9, 0.2, 5).rotation.x = -0.4; // 釣り竿
    p.box("#C8BC98", 0.5, 0.4, 0.3, -0.5, 0.9, 0.3); // 魚かご
  } else if (npc.role === "boatman") {
    p.cyl("#3A3A44", 0.75, 0.8, 0.35, 0, 2.15, 0, 10); // 帽子
    p.box("#C8B890", 0.12, 0.12, 0.9, 0, 1.6, 0.35); // あごひげ
    p.cyl("#8A6A48", 0.1, 0.12, 3.2, 0.8, 1.6, 0.1, 5); // 櫂
    p.box("#8A6A48", 0.3, 0.7, 0.08, 0.8, 0.2, 0.1);
  } else if (npc.role === "herbalist") {
    p.cyl("#C8B080", 0.6, 0.7, 0.5, -0.6, 0.85, 0.25, 8); // 薬草のかご
    p.sphere("#5FAE4A", 0.5, -0.6, 1.12, 0.25, 0.6);
    p.box("#4E7A3E", 0.7, 0.18, 0.7, 0, 2.2, 0); // 頭巾
  } else if (npc.role === "alchemist") {
    p.cyl("#3A2A4A", 0, 0.9, 1.1, 0, 2.55, 0, 8); // とがり帽子
    p.box("#E8E0D0", 0.55, 0.6, 0.12, 0, 1.0, 0.45); // 前掛け
    p.cyl("#7AE0C8", 0.2, 0.3, 0.4, 0.62, 1.15, 0.35, 8); // 薬びん
  } else if (npc.role === "receptionist") {
    p.box("#E8C85A", 0.22, 0.22, 0.06, 0.25, 1.4, 0.45); // 胸のバッジ
    p.box("#F2E6C0", 0.5, 0.65, 0.05, -0.62, 1.15, 0.35); // 書類
  } else if (hash(npc.id) % 2 === 0) {
    p.cyl(c.trim, 0.9, 1.1, 0.12, 0, 2.05 * s, 0, 10); // つば広の帽子
    p.cyl(c.robe, 0.55, 0.62, 0.3, 0, 2.18 * s, 0, 10);
  }
  return p.build(`npc-${npc.id}`);
}
