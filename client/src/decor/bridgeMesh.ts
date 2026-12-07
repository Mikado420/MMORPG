import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { BRIDGES, BRIDGE_DECK_LIFT_M, BRIDGE_LENGTH_M, BRIDGE_WIDTH_M, SUSPENSION_BRIDGE, bridgeEndHeights, colToWorld, rowToWorld } from "@mmorpg/shared";
import { bakeTemplate, paint } from "../modelKit";
import { BRIDGE_VIEW as V } from "../terrain/riverConfig";
import type { Terrain } from "../terrain/terrain";

/** a から b へ向かう細長い箱（長さ方向が a→b）。横幅 w、厚み h。lateral は横にずらす量（m） */
function beam(scene: Scene, name: string, color: string, a: Vector3, b: Vector3, w: number, h: number, lateral = 0, lift = 0): Mesh {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const horiz = Math.hypot(dx, dz);
  const len = Math.hypot(horiz, b.y - a.y);
  const m = paint(CreateBox(name, { width: len, height: h, depth: w }, scene), color);
  const nx = horiz > 0 ? -dz / horiz : 0;
  const nz = horiz > 0 ? dx / horiz : 1;
  m.position.set((a.x + b.x) / 2 + nx * lateral, (a.y + b.y) / 2 + lift, (a.z + b.z) / 2 + nz * lateral);
  m.rotationQuaternion = Quaternion.RotationYawPitchRoll(-Math.atan2(dz, dx), 0, Math.atan2(b.y - a.y, horiz));
  return m;
}

/** 4か所の橋（板と手すり）。板の高さは shared の bridgeDeckHeight と同じ式（両端の地面の高さの間を直線でつなぐ） */
function createBridges(scene: Scene, terrain: Terrain): void {
  BRIDGES.forEach((br, i) => {
    const [h0, h1] = bridgeEndHeights(terrain.heights, br);
    const half = BRIDGE_LENGTH_M / 2;
    const a = new Vector3(br.x - br.ax * half, h0 + BRIDGE_DECK_LIFT_M, br.z - br.az * half);
    const b = new Vector3(br.x + br.ax * half, h1 + BRIDGE_DECK_LIFT_M, br.z + br.az * half);
    const parts: Mesh[] = [beam(scene, `br${i}-deck`, V.plank, a, b, BRIDGE_WIDTH_M, V.deckThickness, 0, -V.deckThickness / 2)];
    for (const side of [-1, 1]) {
      const edge = (BRIDGE_WIDTH_M / 2) * side;
      parts.push(beam(scene, `br${i}-rail${side}`, V.rail, a, b, 0.2, 0.2, edge, V.railHeight));
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const p = Vector3.Lerp(a, b, t);
        const post = paint(CreateBox(`br${i}-post${side}${k}`, { width: 0.25, height: V.railHeight, depth: 0.25 }, scene), V.plankDark);
        post.position.set(p.x - br.az * edge, p.y + V.railHeight / 2 - V.deckThickness / 2, p.z + br.ax * edge);
        parts.push(post);
      }
    }
    const mesh = bakeTemplate(scene, `bridge-${i}`, parts);
    mesh.isVisible = true;
    mesh.freezeWorldMatrix();
  });
}

/** 霧の渓谷にかかる吊り橋（見た目だけ。谷の上でたるむ） */
function createSuspensionBridge(scene: Scene, terrain: Terrain): void {
  const p0x = colToWorld(SUSPENSION_BRIDGE.from[0]);
  const p0z = rowToWorld(SUSPENSION_BRIDGE.from[1]);
  const p1x = colToWorld(SUSPENSION_BRIDGE.to[0]);
  const p1z = rowToWorld(SUSPENSION_BRIDGE.to[1]);
  const y0 = terrain.standHeight(p0x, p0z) + 0.5;
  const y1 = terrain.standHeight(p1x, p1z) + 0.5;
  const n = V.suspensionSegments;
  const at = (t: number): Vector3 =>
    new Vector3(p0x + (p1x - p0x) * t, y0 + (y1 - y0) * t - V.suspensionSag * 4 * t * (1 - t), p0z + (p1z - p0z) * t);
  const parts: Mesh[] = [];
  for (let k = 0; k < n; k++) {
    const a = at(k / n);
    const b = at((k + 1) / n);
    parts.push(beam(scene, `sus-deck${k}`, k % 2 ? V.plank : V.plankDark, a, b, V.suspensionWidth, 0.2));
    for (const side of [-1, 1]) {
      const edge = (V.suspensionWidth / 2) * side;
      parts.push(beam(scene, `sus-rope${k}-${side}`, V.rope, a, b, 0.12, 0.12, edge, V.railHeight));
      if (k % 4 === 0) {
        const dx = p1x - p0x;
        const dz = p1z - p0z;
        const l = Math.hypot(dx, dz);
        const post = paint(CreateBox(`sus-post${k}-${side}`, { width: 0.12, height: V.railHeight, depth: 0.12 }, scene), V.rope);
        post.position.set(a.x - (dz / l) * edge, a.y + V.railHeight / 2, a.z + (dx / l) * edge);
        parts.push(post);
      }
    }
  }
  const mesh = bakeTemplate(scene, "suspensionBridge", parts);
  mesh.isVisible = true;
  mesh.freezeWorldMatrix();
}

export function createAllBridges(scene: Scene, terrain: Terrain): void {
  createBridges(scene, terrain);
  createSuspensionBridge(scene, terrain);
}
