import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { MAX_WALK_SLOPE_DEG, SANCTUARY_CENTER, groundHeight, sanctuaryWeight, slopeAngleDeg } from "@mmorpg/shared";
import { seededRandom } from "../decor/thin";
import { StreamedSet } from "../forest/streamed";
import { fxMaterial } from "../forest/sporeCloudFx";
import { bakeTemplate, paint } from "../modelKit";
import type { Terrain } from "../terrain/terrain";
import { SANCTUARY_COLORS as C, SANCTUARY_SCENERY as S } from "./sanctuaryConfig";

/** 浮遊岩：苔をかぶった岩のかたまりと、下にぶら下がる小さな岩、底で光る結晶（足元＝岩の下の端が y=0） */
function floatingRock(scene: Scene, rock: string, moss: string, name: string): Mesh {
  const body = paint(CreateSphere(`${name}-b`, { diameter: 4.4, segments: 4 }, scene), rock);
  body.scaling.set(1, 0.7, 0.9);
  body.position.y = 1.6;
  const under = paint(CreateSphere(`${name}-u`, { diameter: 2.4, segments: 3 }, scene), rock);
  under.position.set(0.3, 0.5, 0.2);
  const cap = paint(CreateSphere(`${name}-m`, { diameter: 3.8, segments: 4 }, scene), moss);
  cap.scaling.set(1, 0.35, 0.85);
  cap.position.y = 2.7;
  const crystal = paint(CreateSphere(`${name}-c`, { diameter: 0.7, segments: 3 }, scene), C.crystal);
  crystal.scaling.y = 1.8;
  crystal.position.set(-0.2, -0.2, 0);
  return bakeTemplate(scene, name, [body, under, cap, crystal], 0.28);
}

/** 光る苔：地面に敷く、平らに広がる青緑の光のかたまり */
function glowMoss(scene: Scene): Mesh {
  const a = paint(CreateSphere("gm-a", { diameter: 3.2, segments: 4 }, scene), C.mossGlow);
  a.scaling.set(1, 0.1, 0.9);
  const b = paint(CreateSphere("gm-b", { diameter: 1.8, segments: 4 }, scene), C.mossGlow);
  b.scaling.set(1, 0.14, 1);
  b.position.set(1.1, 0, 0.5);
  return bakeTemplate(scene, "glowMossTemplate", [a, b], 0.55);
}

/** 漂う光の粒1つ */
interface Mote {
  mesh: Mesh;
  sx: number;
  sz: number;
  vx: number;
  vz: number;
  phase: number;
  lift: number;
}

/**
 * 聖域の景色：浮遊岩・光る苔（置く場所は最初に1回だけ決め、プレイヤーのまわりの分だけ描く）と、
 * プレイヤーのまわりを漂う光の粒（聖域にいるほど濃く見える）。当たり判定はない
 */
export class SanctuaryScenery {
  private sets: StreamedSet[] = [];
  private motes: Mote[] = [];
  private t = 0;

  constructor(scene: Scene, private terrain: Terrain, quality: number) {
    const rocks = C.rock.map((c, i) => new StreamedSet(floatingRock(scene, c, C.rockMoss[i % C.rockMoss.length]!, `sanctRock${i}`), 80));
    const moss = new StreamedSet(glowMoss(scene), 60);
    this.sets = [...rocks, moss];
    const rand = seededRandom(7731);
    const q = Math.min(1, quality);
    const h = terrain.heights;
    const { x: cx, z: cz } = SANCTUARY_CENTER;
    for (let x = cx - S.radius; x < cx + S.radius; x += S.rockSpacing) {
      for (let z = cz - S.radius; z < cz + S.radius; z += S.rockSpacing) {
        const px = x + (rand() - 0.5) * S.rockSpacing;
        const pz = z + (rand() - 0.5) * S.rockSpacing;
        const gh = groundHeight(h, px, pz);
        const w = sanctuaryWeight(px, pz, gh);
        if (w <= 0.3 || rand() > S.rockChance * q) continue;
        const lift = S.rockMinHeight + rand() * (S.rockMaxHeight - S.rockMinHeight);
        const s = 0.6 + rand() * 1.0;
        rocks[Math.floor(rand() * rocks.length)]!.add(px, gh + lift, pz, rand() * 6.28, s, s * (0.8 + rand() * 0.4), s);
      }
    }
    for (let x = cx - S.radius; x < cx + S.radius; x += S.mossSpacing) {
      for (let z = cz - S.radius; z < cz + S.radius; z += S.mossSpacing) {
        const px = x + (rand() - 0.5) * S.mossSpacing;
        const pz = z + (rand() - 0.5) * S.mossSpacing;
        const gh = groundHeight(h, px, pz);
        const w = sanctuaryWeight(px, pz, gh);
        if (w <= 0.3 || slopeAngleDeg(h, px, pz) > MAX_WALK_SLOPE_DEG - 8 || rand() > S.mossChance * w * q) continue;
        const s = 0.6 + rand() * 1.3;
        moss.add(px, gh + 0.06, pz, rand() * 6.28, s, 1, s);
      }
    }
    this.makeMotes(scene, Math.round(S.motes * q), rand);
  }

  private makeMotes(scene: Scene, count: number, rand: () => number): void {
    if (count <= 0) return;
    const base = CreateSphere("sanctMote", { diameter: S.moteSize, segments: 3 }, scene);
    base.material = fxMaterial(scene, "sanctMoteMat", C.mote, true, 0.9);
    base.isPickable = false;
    base.setEnabled(false);
    for (let i = 0; i < count; i++) {
      const mesh = base.createInstance(`sanctMote${i}`);
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.motes.push({
        mesh: mesh as unknown as Mesh,
        sx: rand() * S.moteRadius * 2,
        sz: rand() * S.moteRadius * 2,
        vx: (rand() - 0.5) * 0.9,
        vz: (rand() - 0.5) * 0.9,
        phase: rand() * 6.28,
        lift: 0.8 + rand() * S.moteRise,
      });
    }
  }

  /** プレイヤーのまわり radius（m）の分の岩・苔を描き直す */
  show(x: number, z: number): void {
    for (const s of this.sets) s.show(x, z, S.viewRadius);
  }

  /** 毎フレーム呼ぶ：光の粒を、プレイヤーのまわりで漂わせる（weight は聖域らしさ 0〜1） */
  update(dt: number, x: number, z: number, weight: number): void {
    this.t += dt;
    const R = S.moteRadius;
    for (const m of this.motes) {
      if (weight < 0.03) {
        m.mesh.setEnabled(false);
        continue;
      }
      // 粒は決まった格子の上をゆっくり流れ、プレイヤーのまわりの範囲でぐるっと回り込む
      const u = ((((m.sx + m.vx * this.t - x) % (2 * R)) + 2 * R) % (2 * R)) - R;
      const v = ((((m.sz + m.vz * this.t - z) % (2 * R)) + 2 * R) % (2 * R)) - R;
      const px = x + u;
      const pz = z + v;
      const edge = Math.max(0, 1 - Math.hypot(u, v) / R);
      m.mesh.setEnabled(edge > 0.02);
      const bob = 0.5 + 0.5 * Math.sin(this.t * 0.9 + m.phase);
      m.mesh.position.set(px, this.terrain.standHeight(px, pz) + m.lift + bob * 1.2, pz);
      const s = weight * Math.min(1, edge * 2.2) * (0.7 + 0.5 * bob);
      m.mesh.scaling.setAll(s);
    }
  }
}
