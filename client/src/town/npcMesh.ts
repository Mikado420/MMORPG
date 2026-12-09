import type { Scene } from "@babylonjs/core/scene";
import type { NpcDef } from "@mmorpg/shared";
import { CharModel, type CharLook } from "../character/charModel";
import { type Parts, pick } from "./parts";

/** 町の人の服・髪の色（id から決める） */
const CLOTHES = ["#C9683F", "#4F8F6A", "#B8A040", "#7A6AB8", "#C85A8A", "#4F86B8"];
const HAIR = ["#4A3220", "#C8A050", "#2A2A30", "#8A4A2A", "#D8D0C0"];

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
    case "cook": return { robe: "#F2EEE4", trim: "#C8452E", hair: "#4A2E1C" };
    case "alchemist": return { robe: "#5A3E6E", trim: "#D8C070", hair: "#C8C4CC" };
    default: return { robe: pick(CLOTHES, h), trim: "#F4F0E0", hair: pick(HAIR, h >> 3) };
  }
}

/** 長い服を着る役割（神官・錬金術師） */
const ROBED: ReadonlySet<NpcDef["role"]> = new Set(["priest", "alchemist"]);

/**
 * 町の人。プレイヤーと同じ人の形で、服の色と役割の道具で見分ける。
 * 描く回数を減らすため、肘・膝は曲げない形にする。道具は胴に付ける（座標は足元が原点、前が +z）
 */
export function createNpcModel(scene: Scene, npc: NpcDef): CharModel {
  const c = palette(npc);
  const child = npc.id === "citizen4";
  const look: CharLook = {
    cloth: c.robe,
    trim: c.trim,
    hair: c.hair,
    outfit: ROBED.has(npc.role) ? "robe" : "tunic",
    weapon: "none",
    detailed: false,
    extras: (p) => extras(p, npc, c),
  };
  return new CharModel(scene, `npc-${npc.id}`, look, child ? 0.75 : 1);
}

/** 役割ごとの道具や帽子 */
function extras(p: Parts, npc: NpcDef, c: { robe: string; trim: string; hair: string }): void {
  if (npc.role === "cook") {
    p.cyl("#FFFFFF", 0.3, 0.38, 0.5, 0, 1.98, 0, 10); // コック帽
    p.box("#FFFFFF", 0.46, 0.6, 0.06, 0, 0.95, 0.16); // エプロン
    p.cyl("#8A8E96", 0.2, 0.2, 0.1, 0.5, 0.95, 0.24, 10); // フライパン
    p.box("#4A3A2A", 0.5, 0.06, 0.06, 0.78, 0.95, 0.24);
  } else if (npc.role === "smith") {
    p.box("#3A2A22", 0.4, 0.7, 0.06, 0, 0.95, 0.16); // 前掛け
    p.box("#6B4426", 0.08, 0.9, 0.08, 0.5, 0.95, 0.2); // ハンマーの柄
    p.box("#3A3D44", 0.36, 0.2, 0.2, 0.5, 1.42, 0.2);
    p.box(c.hair, 0.34, 0.24, 0.12, 0, 1.42, 0.2); // ひげ
  } else if (npc.role === "priest") {
    p.cyl(c.trim, 0, 0.5, 0.6, 0, 2.08, 0, 8); // 高い帽子
    p.cyl("#FFFFFF", 0.08, 0.08, 2.2, -0.5, 1.1, 0.12, 6); // 杖
    p.sphere("#BFE8FF", 0.24, -0.5, 2.25, 0.12);
  } else if (npc.role === "merchant") {
    p.box("#E8C85A", 0.5, 0.45, 0.3, 0, 1.15, -0.28); // 背中の荷袋
    p.sphere("#FFD84A", 0.24, 0.3, 0.92, 0.2); // 金貨の袋
    p.cyl("#F2E6C0", 0.42, 0.56, 0.26, 0, 1.86, -0.02, 10); // ターバン
  } else if (npc.role === "fisher") {
    p.cyl("#D8C890", 0.9, 0.95, 0.06, 0, 1.84, 0, 10); // 麦わら帽子
    p.cyl("#D8C890", 0.42, 0.5, 0.2, 0, 1.94, 0, 10);
    p.cyl("#6B4A2A", 0.04, 0.07, 2.4, 0.45, 1.6, 0.4, 5).rotation.x = -0.5; // 釣り竿
    p.box("#C8BC98", 0.4, 0.32, 0.26, -0.4, 0.7, 0.1); // 魚かご
  } else if (npc.role === "boatman") {
    p.cyl("#3A3A44", 0.56, 0.6, 0.26, 0, 1.9, 0, 10); // 帽子
    p.box("#C8B890", 0.1, 0.1, 0.5, 0, 1.42, 0.24); // あごひげ
    p.cyl("#8A6A48", 0.08, 0.1, 2.9, 0.5, 1.4, 0.12, 5); // 櫂
    p.box("#8A6A48", 0.26, 0.6, 0.06, 0.5, 0.15, 0.12);
  } else if (npc.role === "herbalist") {
    p.cyl("#C8B080", 0.46, 0.54, 0.38, -0.45, 0.72, 0.2, 8); // ハーブのかご
    p.sphere("#5FAE4A", 0.4, -0.45, 0.93, 0.2, 0.6);
    p.box("#4E7A3E", 0.56, 0.14, 0.56, 0, 1.86, -0.02); // 頭巾
  } else if (npc.role === "alchemist") {
    p.cyl("#3A2A4A", 0, 0.62, 0.75, 0, 2.15, 0, 8); // とがり帽子
    p.box("#E8E0D0", 0.36, 0.5, 0.06, 0, 1.0, 0.16); // 前掛け
    p.cyl("#7AE0C8", 0.16, 0.24, 0.32, 0.42, 0.78, 0.16, 8); // 薬びん
  } else if (npc.role === "receptionist") {
    p.box("#E8C85A", 0.14, 0.14, 0.05, 0.12, 1.2, 0.15); // 胸のバッジ
    p.box("#F2E6C0", 0.36, 0.46, 0.04, -0.42, 0.85, 0.2); // 書類
  } else if (hash(npc.id) % 2 === 0) {
    p.cyl(c.trim, 0.76, 0.86, 0.06, 0, 1.84, 0, 10); // つば広の帽子
    p.cyl(c.robe, 0.42, 0.48, 0.22, 0, 1.94, 0, 10);
  }
}
