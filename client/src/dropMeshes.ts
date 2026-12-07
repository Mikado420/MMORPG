import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ITEM_IDS, type ItemId } from "@mmorpg/shared";
import { bakeTemplate, paint } from "./modelKit";
import { DROP_LOOK } from "./sceneConfig";

/** 落ちているアイテムの、種類ごとの元の形（小さく、色と形で見分けられるように） */
export function buildDropTemplates(scene: Scene): Record<ItemId, Mesh> {
  const glow = DROP_LOOK.glow;
  const bake = (name: string, parts: Mesh[]) => bakeTemplate(scene, name, parts, glow);
  const sphere = (color: string, d: number, sx = 1, sy = 1, sz = 1) => {
    const m = paint(CreateSphere(`drop-${color}`, { diameter: d, segments: 6 }, scene), color);
    m.scaling.set(sx, sy, sz);
    return m;
  };
  const box = (color: string, w: number, h: number, d: number) => paint(CreateBox(`drop-${color}`, { width: w, height: h, depth: d }, scene), color);
  const fang = (color: string, h: number, d: number, x = 0) => {
    const m = paint(CreateCylinder(`drop-${color}`, { height: h, diameterTop: 0, diameterBottom: d, tessellation: 6 }, scene), color);
    m.rotation.z = 0.5;
    m.position.x = x;
    return m;
  };
  const bone = () => {
    const m = paint(CreateCylinder("drop-bone", { height: 0.22, diameter: 0.07, tessellation: 6 }, scene), DROP_LOOK.bone);
    m.rotation.x = Math.PI / 2;
    m.position.z = -0.2;
    return m;
  };
  const iron = box(DROP_LOOK.crude_iron, 0.3, 0.1, 0.22);
  iron.rotation.y = 0.5;
  const iron2 = box(DROP_LOOK.crude_iron, 0.18, 0.08, 0.14);
  iron2.position.set(0.12, 0.08, 0.06);
  const specific: Partial<Record<ItemId, Mesh>> = {
    slime_jelly: bake("dropJelly", [sphere(DROP_LOOK.slime_jelly, 0.34, 1, 0.7, 1)]),
    rabbit_fur: bake("dropFur", [box(DROP_LOOK.rabbit_fur, 0.42, 0.08, 0.32)]),
    beast_meat: bake("dropMeat", [sphere(DROP_LOOK.beast_meat, 0.3, 1, 0.8, 1.2), bone()]),
    beast_fang: bake("dropFang", [fang(DROP_LOOK.beast_fang, 0.3, 0.1, -0.06), fang(DROP_LOOK.beast_fang, 0.24, 0.08, 0.08)]),
    boar_meat: bake("dropBoarMeat", [sphere(DROP_LOOK.boar_meat, 0.36, 1.2, 0.8, 1), bone()]),
    hard_hide: bake("dropHide", [box(DROP_LOOK.hard_hide, 0.46, 0.1, 0.36)]),
    crude_iron: bake("dropIron", [iron, iron2]),
    boar_king_tusk: bake("dropTusk", [fang(DROP_LOOK.boar_king_tusk, 0.55, 0.16)]),
    // ゴブリンの洞窟（B7）
    old_arrowhead: bake("dropArrowhead", [fang(DROP_LOOK.old_arrowhead, 0.22, 0.14, -0.08), fang(DROP_LOOK.old_arrowhead, 0.2, 0.12, 0.08)]),
    curse_bone: bake("dropCurseBone", [sphere(DROP_LOOK.curse_bone, 0.22, 1, 1, 1), bone()]),
    chief_horn: bake("dropChiefHorn", [fang(DROP_LOOK.chief_horn, 0.5, 0.18, -0.1), fang(DROP_LOOK.chief_horn, 0.5, 0.18, 0.1)]),
  };
  // 敵が落とさない素材（採取・釣りで手に入るもの）は、地面に落ちないが、型のために小さな袋の形を当てる
  const generic = bake("dropGeneric", [sphere("#d8c9a0", 0.3, 1, 0.8, 1)]);
  return Object.fromEntries(ITEM_IDS.map((id) => [id, specific[id] ?? generic])) as Record<ItemId, Mesh>;
}
