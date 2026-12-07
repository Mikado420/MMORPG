import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { colToWorld, gorgeWeight, groundHeight, onSuspensionBridge, rowToWorld, slopeAngleDeg, MAX_WALK_SLOPE_DEG } from "@mmorpg/shared";
import { StreamedSet } from "../forest/streamed";
import { seededRandom } from "../decor/thin";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { GORGE_COLORS as C, GORGE_SCENERY as S } from "./gorgeConfig";

/** 苔むした岩：ごつごつした丸い岩に、上に苔をかぶせる（足元が y=0、高さ約 2.4m） */
function mossRock(scene: Scene, rock: string, moss: string, name: string): Mesh {
  const body = paint(CreateSphere(`${name}-b`, { diameter: 3.2, segments: 4 }, scene), rock);
  body.scaling.set(1, 0.75, 0.9);
  body.position.y = 1.0;
  const side = paint(CreateSphere(`${name}-s`, { diameter: 2, segments: 3 }, scene), rock);
  side.position.set(1.2, 0.6, 0.4);
  const cap = paint(CreateSphere(`${name}-m`, { diameter: 2.8, segments: 4 }, scene), moss);
  cap.scaling.set(1, 0.4, 0.85);
  cap.position.y = 1.9;
  return bakeTemplate(scene, name, [body, side, cap]);
}

/** 岩の柱：太い角ばった岩が重なって高くそびえる（足元が y=0、高さ約 22m）。谷の壁の上にまばらに立てる */
function pillar(scene: Scene, color: string, moss: string, name: string): Mesh {
  const parts: Mesh[] = [];
  [
    [6, 8, 9, 0],
    [5, 6.5, 10, 8],
    [3.6, 4.6, 7, 15],
  ].forEach(([bot, top, h, y], i) => {
    const m = paint(CreateCylinder(`${name}-${i}`, { height: h!, diameterBottom: bot!, diameterTop: top! * 0.8, tessellation: 6 }, scene), color);
    m.position.set(i * 0.4, y! + h! / 2, 0);
    m.rotation.y = i * 0.5;
    parts.push(m);
  });
  const cap = paint(CreateSphere(`${name}-cap`, { diameter: 4, segments: 3 }, scene), moss);
  cap.scaling.y = 0.4;
  cap.position.set(0.8, 22.2, 0);
  parts.push(cap);
  return bakeTemplate(scene, name, parts);
}

/**
 * 渓谷の岩の景色：苔むした岩（草地に散らす）と、谷の壁の上にそびえる岩の柱（切り立った岩壁）。
 * 置く場所は最初に1回だけ決め、プレイヤーのまわりの分だけ描く（森の木と同じ。quality で数を減らす）。
 * 当たり判定はない
 */
export class GorgeRocks {
  private sets: StreamedSet[] = [];

  constructor(scene: Scene, terrain: Terrain, quality: number) {
    const rocks = C.rock.map((c, i) => new StreamedSet(mossRock(scene, c, C.moss[i]!, `gorgeRock${i}`), 60));
    const pillars = C.pillar.map((c, i) => new StreamedSet(pillar(scene, c, C.moss[i]!, `gorgePillar${i}`), 120));
    this.sets = [...rocks, ...pillars];
    const rand = seededRandom(5521);
    const q = Math.min(1, quality);
    const x0 = colToWorld(S.minCol);
    const x1 = colToWorld(S.maxCol);
    const z0 = rowToWorld(S.maxRow);
    const z1 = rowToWorld(S.minRow);
    const h = terrain.heights;
    for (let x = x0; x < x1; x += S.spacing) {
      for (let z = z0; z < z1; z += S.spacing) {
        const px = x + (rand() - 0.5) * S.spacing;
        const pz = z + (rand() - 0.5) * S.spacing;
        const gh = groundHeight(h, px, pz);
        const w = gorgeWeight(px, pz, gh);
        if (w <= 0.05 || onSuspensionBridge(px, pz) || rand() > S.chance * w * q) continue;
        const s = 0.7 + rand() * 1.1;
        rocks[Math.floor(rand() * rocks.length)]!.add(px, gh - 0.3, pz, rand() * 6.28, s, s * (0.8 + rand() * 0.5), s);
      }
    }
    for (let x = x0; x < x1; x += S.pillarSpacing) {
      for (let z = z0; z < z1; z += S.pillarSpacing) {
        const px = x + (rand() - 0.5) * S.pillarSpacing;
        const pz = z + (rand() - 0.5) * S.pillarSpacing;
        const gh = groundHeight(h, px, pz);
        const w = gorgeWeight(px, pz, gh);
        // 急な斜面（谷の壁）だけに立てる
        if (w <= 0.3 || slopeAngleDeg(h, px, pz) < MAX_WALK_SLOPE_DEG + 6 || rand() > S.pillarChance * q) continue;
        const s = 0.6 + rand() * 0.9;
        pillars[Math.floor(rand() * pillars.length)]!.add(px, gh - 3, pz, rand() * 6.28, s, s * (0.8 + rand() * 0.6), s);
      }
    }
  }

  /** プレイヤーのまわり radius（m）の分だけ描く */
  show(x: number, z: number, radius: number): void {
    for (const s of this.sets) s.show(x, z, radius);
  }
}
