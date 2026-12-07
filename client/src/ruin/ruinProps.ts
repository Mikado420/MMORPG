import { Constants } from "@babylonjs/core/Engines/constants";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { ENEMY_DEFS, RUIN_DOORS, RUIN_EXIT, RUIN_HALLS, RUIN_SWITCHES, RUIN_SWITCH_RANGE } from "@mmorpg/shared";
import { Parts } from "../town/parts";
import { RUIN_PROPS as C } from "./ruinConfig";

/** 遺跡だけの小物を、届いた様子に合わせて動かす */
export interface RuinProps {
  /** 扉ごとの開き具合（開いた扉は床へ沈み、スイッチの色が変わる） */
  setDoors(open: readonly boolean[]): void;
  /** 起動している床の仕掛け（x, z, x, z, …）。消えたものは、その場所で光って作動する */
  setTraps(traps: readonly number[]): void;
  update(dt: number): void;
}

/** 光って見える材質（足し合わせて描き、霧で暗くしない） */
function glow(scene: Scene, name: string, hex: string, alpha: number): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.emissiveColor = Color3.FromHexString(hex);
  mat.diffuseColor = Color3.Black();
  mat.disableLighting = true;
  mat.alpha = alpha;
  mat.alphaMode = Constants.ALPHA_ADD;
  mat.fogEnabled = false;
  return mat;
}

/** 舟着き場：まわりの湖面、つないである舟、遺跡の入口の柱と梁。広間の柱 */
function createLanding(scene: Scene): void {
  const water = CreateDisc("ruinWater", { radius: 42, tessellation: 40 }, scene);
  const wm = new StandardMaterial("ruinWaterMat", scene);
  wm.diffuseColor = Color3.FromHexString(C.water);
  wm.specularColor = new Color3(0.3, 0.35, 0.4);
  wm.alpha = 0.9;
  water.material = wm;
  water.rotation.x = Math.PI / 2;
  water.position.set(0, -0.35, -4);
  water.isPickable = false;

  const p = new Parts(scene);
  // 舟（舟の出口のすぐ南の湖面に浮かぶ）
  p.box(C.boat, 1.6, 0.5, 3.6, 0, 0, -2.4);
  p.box(C.boatInside, 1.2, 0.2, 3.0, 0, 0.2, -2.4);
  p.box(C.boat, 1.6, 0.12, 0.3, 0, 0.3, -1.3);
  const boat = p.build("ruinBoat");
  boat.position.set(RUIN_EXIT.x, -0.25, RUIN_EXIT.z);
  boat.freezeWorldMatrix();

  const s = new Parts(scene);
  // 舟着き場の岸の石（湖に面していて、壁はない。北の入口と南の舟のところはあける）
  const landing = RUIN_HALLS[0]!;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.35 || Math.abs(a - Math.PI) < 0.3) continue;
    const r = landing.r + 0.3 + (i % 3) * 0.25;
    s.sphere(i % 2 ? C.pillar : C.moss, 0.9 + (i % 4) * 0.25, landing.x + Math.sin(a) * r, 0.1, landing.z + Math.cos(a) * r, 0.55);
  }
  // 遺跡の入口（舟着き場の北の通路の口）
  for (const k of [-1, 1]) {
    s.box(C.pillar, 1.1, 5, 1.1, k * 3.1, 2.5, 8);
    s.box(C.moss, 1.15, 0.3, 1.15, k * 3.1, 0.2, 8);
  }
  s.box(C.pillar, 8, 1, 1.4, 0, 5.3, 8);
  s.box(C.moss, 8.1, 0.2, 1.45, 0, 5.85, 8);
  // 広間の柱（崩れかけたものも）
  RUIN_HALLS.forEach((h, i) => {
    if (i === 0 || h.r < 9) return;
    for (const a of [0.8, 2.4, 3.9, 5.5]) {
      const x = h.x + Math.sin(a + i) * (h.r - 1.6);
      const z = h.z + Math.cos(a + i) * (h.r - 1.6);
      const tall = (i + Math.round(a)) % 3 === 0 ? 1.6 : 4.2;
      s.cyl(C.pillar, 1.1, 1.3, tall, x, tall / 2, z, 8);
    }
  });
  s.build("ruinPillars").freezeWorldMatrix();
}

/**
 * D2 湖底の遺跡の小物：舟着き場と舟、入口の柱、仕掛け扉、床のスイッチ、床の仕掛けの印と光。
 * 扉とスイッチは、届いた様子（どの扉が開いているか）に合わせて動かす
 */
export function createRuinProps(scene: Scene): RuinProps {
  createLanding(scene);
  const doors = RUIN_DOORS.map((d, i) => {
    const p = new Parts(scene);
    p.box(C.door, d.r * 2 + 0.4, C.doorHeight, C.doorDepth, 0, C.doorHeight / 2, 0);
    p.box(C.doorRune, d.r * 1.2, 0.18, C.doorDepth + 0.04, 0, C.doorHeight * 0.6, 0);
    p.box(C.doorRune, 0.18, C.doorHeight * 0.5, C.doorDepth + 0.04, 0, C.doorHeight * 0.55, 0);
    const mesh = p.build(`ruinDoor${i}`, 0.15);
    mesh.position.set(d.x, 0, d.z);
    mesh.rotation.y = d.facing;
    return { mesh, open: false, sink: 0 };
  });
  const offMat = glow(scene, "ruinSwitchOff", C.switchOff, 0.8);
  const onMat = glow(scene, "ruinSwitchOn", C.switchOn, 0.8);
  const switches = RUIN_SWITCHES.map((s, i) => {
    const stone = CreateCylinder(`ruinSwitch${i}`, { diameter: RUIN_SWITCH_RANGE * 2, height: 0.16, tessellation: 20 }, scene);
    const sm = new StandardMaterial(`ruinSwitchStone${i}`, scene);
    sm.diffuseColor = Color3.FromHexString(C.switchStone);
    stone.material = sm;
    stone.position.set(s.x, 0.08, s.z);
    const rune = CreateTorus(`ruinSwitchRune${i}`, { diameter: RUIN_SWITCH_RANGE * 1.4, thickness: 0.12, tessellation: 24 }, scene);
    rune.material = offMat;
    rune.position.set(s.x, 0.18, s.z);
    for (const m of [stone, rune]) m.isPickable = false;
    return { stone, rune };
  });

  // 床の仕掛け：起動中は赤い輪が脈打ち、作動すると光の柱が立つ
  const radius = ENEMY_DEFS.ruin_guardian.traps!.radius;
  const warnMat = glow(scene, "ruinTrapWarn", C.trapWarn, 0.6);
  const burstMat = glow(scene, "ruinTrapBurst", C.trapBurst, 0.7);
  const warns: Mesh[] = [];
  const bursts: Array<{ mesh: Mesh; left: number }> = [];
  let armed: number[] = [];
  const warnAt = (i: number): Mesh => {
    while (warns.length <= i) {
      const m = CreateDisc(`ruinTrapWarn${warns.length}`, { radius, tessellation: 28 }, scene);
      m.material = warnMat;
      m.rotation.x = Math.PI / 2;
      m.isPickable = false;
      warns.push(m);
    }
    return warns[i]!;
  };
  const burstAt = (x: number, z: number): void => {
    let b = bursts.find((k) => k.left <= 0);
    if (!b) {
      const mesh = CreateCylinder(`ruinTrapBurst${bursts.length}`, { diameter: radius * 2, height: 3, tessellation: 20 }, scene);
      mesh.material = burstMat;
      mesh.isPickable = false;
      b = { mesh, left: 0 };
      bursts.push(b);
    }
    b.left = C.trapBurstSec;
    b.mesh.position.set(x, 1.5, z);
    b.mesh.setEnabled(true);
  };

  let t = 0;
  return {
    setDoors(open) {
      doors.forEach((d, i) => (d.open = open[i] === true));
      switches.forEach((s, i) => {
        const on = open[i] === true;
        s.rune.material = on ? onMat : offMat;
        s.stone.position.y = on ? 0.02 : 0.08;
      });
    },
    setTraps(traps) {
      // 消えた仕掛けは作動した
      for (let i = 0; i < armed.length; i += 2) {
        const still = traps.some((_, j) => j % 2 === 0 && traps[j] === armed[i] && traps[j + 1] === armed[i + 1]);
        if (!still) burstAt(armed[i]!, armed[i + 1]!);
      }
      armed = [...traps];
      const n = traps.length / 2;
      for (let i = 0; i < Math.max(n, warns.length); i++) {
        if (i >= n) {
          warns[i]!.setEnabled(false);
          continue;
        }
        const m = warnAt(i);
        m.position.set(traps[i * 2]!, 0.06, traps[i * 2 + 1]!);
        m.setEnabled(true);
      }
    },
    update(dt) {
      t += dt;
      for (const d of doors) {
        const goal = d.open ? 1 : 0;
        d.sink += Math.sign(goal - d.sink) * Math.min(Math.abs(goal - d.sink), dt / C.doorOpenSec);
        d.mesh.position.y = -d.sink * (C.doorHeight + 0.1);
        d.mesh.setEnabled(d.sink < 0.999);
      }
      warnMat.alpha = 0.2 + Math.abs(Math.sin(t * 8)) * 0.35;
      for (const b of bursts) {
        if (b.left <= 0) continue;
        b.left -= dt;
        b.mesh.scaling.set(1, 1 + (1 - b.left / C.trapBurstSec), 1);
        if (b.left <= 0) b.mesh.setEnabled(false);
      }
    },
  };
}
