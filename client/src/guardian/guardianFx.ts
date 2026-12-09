import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  GUARDIAN_MOVES,
  GUARDIAN_RADIUS,
  GUARDIAN_ROOTS,
  PILLARS,
  PILLAR_RADIUS,
  type EnemySnapshot,
  type GuardianStatus,
} from "@mmorpg/shared";
import { fxMaterial } from "../forest/sporeCloudFx";
import { Parts } from "../town/parts";
import { GUARDIAN_PROPS as C } from "./guardianConfig";

const flat = <T extends Mesh>(m: T): T => {
  m.isPickable = false;
  m.setEnabled(false);
  return m;
};

/**
 * 守護神の技の見た目（当たりは server が決める。ここは知らせと演出だけ）：
 * 構えの知らせ（突進の道・角の薙ぎ払いの扇・踏みつけの円）、根の範囲攻撃の印と根、
 * 森の咆哮（光る角・柱の陰の印・咆哮の波）、蔦の拘束（縛られた人の足元の蔦）
 */
export class GuardianFx {
  private t = 0;
  private warnMat;
  private charge: Mesh;
  private sweep: Mesh;
  private stomp: Mesh;
  private rootMat;
  private rootMarks: Mesh[] = [];
  private spikes: Mesh;
  private spikeShow: Array<{ mesh: Mesh; left: number }> = [];
  private armed: number[] = [];
  private horn: Mesh;
  private shadows: Mesh[];
  private wave: Mesh;
  private waveLeft = 0;
  private vine: Mesh;
  private vines: Mesh[] = [];

  constructor(private scene: Scene) {
    this.warnMat = fxMaterial(scene, "guardianWarn", C.warn, true, C.warnAlpha);
    const charge = GUARDIAN_MOVES.charge;
    const width = (GUARDIAN_RADIUS + (charge.sweep ?? 0) + 0.6) * 2;
    this.charge = flat(CreateGround("guardianChargeWarn", { width, height: charge.dashDistance! + GUARDIAN_RADIUS }, scene));
    const beam = GUARDIAN_MOVES.sweep.beam!;
    const arc = beam.arcDeg / 360;
    this.sweep = flat(CreateDisc("guardianSweepWarn", { radius: GUARDIAN_RADIUS + beam.range, arc, tessellation: 40 }, scene));
    this.stomp = flat(CreateDisc("guardianStompWarn", { radius: GUARDIAN_MOVES.stomp.slam!.radius, tessellation: 40 }, scene));
    for (const m of [this.charge, this.sweep, this.stomp]) m.material = this.warnMat;
    this.rootMat = fxMaterial(scene, "guardianRootWarn", C.roots, true, 0.45);
    // 根：地面から突き出る尖った根を、ひとまとめにした形（作動した場所に少しのあいだ出す）
    const sp = new Parts(scene);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const r = i === 0 ? 0 : GUARDIAN_ROOTS.radius * 0.55;
      sp.cyl(C.rootSpike, 0, 0.5, 1.8 - (i === 0 ? 0 : 0.5), Math.sin(a) * r, 0.8, Math.cos(a) * r, 5);
    }
    this.spikes = flat(sp.build("guardianRootSpike", 0.1));
    // 光る角（咆哮の構え）と、柱の陰の印、咆哮の波
    this.horn = flat(CreateSphere("guardianHornGlow", { diameter: 3.2, segments: 8 }, scene));
    this.horn.material = fxMaterial(scene, "guardianHorn", C.roarGlow, true, 0.55);
    const shadowMat = fxMaterial(scene, "guardianShadow", C.shadow, true, 0.35);
    this.shadows = PILLARS.map((_, i) => {
      const m = flat(CreateGround(`guardianShadow${i}`, { width: PILLAR_RADIUS * 1.8, height: C.shadowLength }, scene));
      m.material = shadowMat;
      return m;
    });
    this.wave = flat(CreateTorus("guardianRoarWave", { diameter: 2, thickness: 0.25, tessellation: 40 }, scene));
    this.wave.material = fxMaterial(scene, "guardianWave", C.wave, true, 0.7);
    // 蔦：足元の輪と、からみつく蔦
    const vp = new Parts(scene);
    vp.cyl(C.vine, 1.3, 1.5, 0.25, 0, 0.12, 0, 10);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      vp.cyl(i % 2 ? C.vineLight : C.vine, 0.08, 0.2, 1.5, Math.sin(a) * 0.45, 0.75, Math.cos(a) * 0.45, 5);
    }
    this.vine = flat(vp.build("guardianVine", 0.2));
  }

  /** 根の範囲攻撃の印（x, z, x, z, …）。消えたものは作動して、その場所に根が突き出る */
  setTraps(list: readonly number[]): void {
    for (let i = 0; i < this.armed.length; i += 2) {
      const still = list.some((_, j) => j % 2 === 0 && list[j] === this.armed[i] && list[j + 1] === this.armed[i + 1]);
      if (still) continue;
      const mesh = this.spikes.clone(`guardianSpike${i}`);
      mesh.position.set(this.armed[i]!, 0, this.armed[i + 1]!);
      mesh.setEnabled(true);
      this.spikeShow.push({ mesh, left: 0.8 });
    }
    this.armed = [...list];
    const n = list.length / 2;
    for (let i = 0; i < Math.max(n, this.rootMarks.length); i++) {
      if (i >= n) {
        this.rootMarks[i]!.setEnabled(false);
        continue;
      }
      if (!this.rootMarks[i]) {
        const m = flat(CreateDisc(`guardianRootWarn${i}`, { radius: GUARDIAN_ROOTS.radius, tessellation: 24 }, this.scene));
        m.material = this.rootMat;
        m.rotation.x = Math.PI / 2;
        this.rootMarks[i] = m;
      }
      this.rootMarks[i]!.position.set(list[i * 2]!, 0.07, list[i * 2 + 1]!);
      this.rootMarks[i]!.setEnabled(true);
    }
  }

  /** 咆哮が響いた（波を広げる） */
  roared(g: EnemySnapshot | null): void {
    if (!g) return;
    this.wave.position.set(g.x, 0.5, g.z);
    this.waveLeft = 0.8;
  }

  /**
   * 毎フレーム呼ぶ。g は守護神（いなければ null）、roarLeft は咆哮までの残り秒、
   * bound は縛られている人の足元
   */
  update(dt: number, g: EnemySnapshot | null, status: GuardianStatus | null, roarLeft: number, bound: ReadonlyArray<{ x: number; z: number }>): void {
    this.t += dt;
    const alive = !!g && g.hp > 0;
    const roaring = alive && roarLeft > 0;
    const winding = alive && !roaring && g!.act === "windup" && !!status;
    this.warnMat.alpha = C.warnAlpha * (0.6 + 0.4 * Math.abs(Math.sin(this.t * 8)));
    this.charge.setEnabled(winding && status!.move === "charge");
    this.sweep.setEnabled(winding && status!.move === "sweep");
    this.stomp.setEnabled(winding && status!.move === "stomp");
    if (winding) this.placeWarn(g!, status!);
    this.rootMat.alpha = 0.25 + Math.abs(Math.sin(this.t * 7)) * 0.35;
    for (const s of this.spikeShow) {
      s.left -= dt;
      s.mesh.scaling.y = Math.min(1, (0.8 - s.left) * 6);
      if (s.left <= 0) s.mesh.dispose();
    }
    this.spikeShow = this.spikeShow.filter((s) => s.left > 0);
    // 咆哮の構え：角が光り、柱の陰に印を出す
    this.horn.setEnabled(roaring);
    for (const m of this.shadows) m.setEnabled(roaring);
    if (roaring) this.placeRoar(g!, roarLeft);
    if (this.waveLeft > 0) {
      this.waveLeft -= dt;
      const k = 2 + (0.8 - this.waveLeft) * 45;
      this.wave.scaling.set(k, 1, k);
      this.wave.setEnabled(this.waveLeft > 0);
    }
    // 蔦（縛られている人の数だけ）
    while (this.vines.length < bound.length) this.vines.push(this.vine.clone(`guardianVine${this.vines.length}`));
    this.vines.forEach((v, i) => {
      const at = bound[i];
      v.setEnabled(!!at);
      if (!at) return;
      v.position.set(at.x, 0, at.z);
      v.rotation.y = this.t * 1.5;
    });
  }

  /** 構えの知らせを、守護神の位置と向きに合わせる */
  private placeWarn(g: EnemySnapshot, status: GuardianStatus): void {
    const dx = Math.sin(g.facing);
    const dz = Math.cos(g.facing);
    if (status.move === "charge") {
      const len = GUARDIAN_MOVES.charge.dashDistance! + GUARDIAN_RADIUS;
      this.charge.position.set(g.x + (dx * len) / 2, 0.06, g.z + (dz * len) / 2);
      this.charge.rotation.y = g.facing;
    } else if (status.move === "sweep") {
      // 円盤の扇は +x から反時計回りに開く。寝かせたあと、扇の真ん中が向きに来るよう回す
      const arc = (GUARDIAN_MOVES.sweep.beam!.arcDeg * Math.PI) / 180;
      this.sweep.position.set(g.x, 0.06, g.z);
      this.sweep.rotation.set(Math.PI / 2, 0, Math.PI / 2 - g.facing - arc / 2);
    } else {
      this.stomp.position.set(g.x, 0.06, g.z);
      this.stomp.rotation.x = Math.PI / 2;
    }
  }

  /** 光る角と、守護神から見た柱の陰（柱の向こう側）の印 */
  private placeRoar(g: EnemySnapshot, roarLeft: number): void {
    const pulse = 1 + 0.25 * Math.sin(this.t * (10 + (3 - roarLeft) * 6));
    this.horn.position.set(g.x + Math.sin(g.facing) * 2.3, 7, g.z + Math.cos(g.facing) * 2.3);
    this.horn.scaling.setAll(pulse);
    PILLARS.forEach((p, i) => {
      const d = Math.hypot(p.x - g.x, p.z - g.z) || 1;
      const ux = (p.x - g.x) / d;
      const uz = (p.z - g.z) / d;
      const off = PILLAR_RADIUS + C.shadowLength / 2;
      const m = this.shadows[i]!;
      m.position.set(p.x + ux * off, 0.08, p.z + uz * off);
      m.rotation.y = Math.atan2(ux, uz);
    });
  }
}
