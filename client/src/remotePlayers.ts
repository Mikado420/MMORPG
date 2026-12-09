import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { PLAYER_HEIGHT, PLAYER_WALK_SPEED, RAPID_INTERVAL, RAPID_SHOTS, REMOTE_INTERP_DELAY_MS, STATE_PATCH_INTERVAL_MS, type JobId, type SkillId, type WorldStateView, isDashing, isMeleeJob } from "@mmorpg/shared";
import { SwingEffect } from "./attackFx";
import { MeleeEffects } from "./meleeFx";
import { audio } from "./audio/audio";
import { ATTACK_SOUND } from "./audio/audioConfig";
import { playRemoteSkill } from "./audio/gameSounds";
import { SkillEffects } from "./skillFx";
import { SpiritView } from "./spiritFx";
import type { Ground } from "./ground";
import type { MagicFx } from "./magicFx";
import { createPlayerAvatar, lerpAngle, playerLook, type PlayerAvatar } from "./playerMesh";

/** ある時刻に受け取った位置 */
interface Snapshot {
  t: number;
  x: number;
  z: number;
  facing: number;
  /** その時点までに通常攻撃をした回数 */
  attackCount: number;
  skillCount: number;
  lastSkill: SkillId;
  job: JobId;
  weaponTier: number;
  /** 倒れているか */
  down: boolean;
  /** 速さ・同じ方向へ動き続けている時間・回避中か（体の動きに使う） */
  speed: number;
  dashTime: number;
  dodging: boolean;
}

interface Remote {
  mesh: Mesh;
  avatar: PlayerAvatar;
  /** 古い順 */
  buf: Snapshot[];
  /** 表示から外れた、ひとつ前の位置（瞬間移動の前の場所に使う） */
  last: Snapshot;
  job: JobId;
  weaponTier: number;
  swing: SwingEffect;
  skillFx: SkillEffects;
  meleeFx: MeleeEffects;
  spirits: SpiritView;
  /** スキルの動きを見せ終わった回数 */
  shownSkillCount: number;
  /** 攻撃の動きを見せ終わった回数 */
  shownAttackCount: number;
}

/**
 * ほかのプレイヤーの表示。
 * 届いた位置を少し遅らせて（REMOTE_INTERP_DELAY_MS）、2つの位置の間を補って動かす。
 */
export class RemotePlayers {
  private remotes = new Map<string, Remote>();
  constructor(
    private scene: Scene,
    private terrain: Ground,
    private magic: MagicFx,
  ) {
  }

  /** サーバーから全員の状態が届いたら呼ぶ（now は performance.now()） */
  onState(state: WorldStateView, selfId: string, now: number): void {
    const seen = new Set<string>();
    state.players.forEach((p, id) => {
      if (id === selfId) return;
      seen.add(id);
      const snap: Snapshot = { t: now, x: p.x, z: p.z, facing: p.facing, attackCount: p.attackCount, skillCount: p.skillCount, lastSkill: p.lastSkill, job: p.job, weaponTier: p.weaponTier ?? 0, down: p.hp <= 0, speed: p.speed, dashTime: p.dashTime, dodging: p.dodgeTimeLeft > 0 };
      const remote = this.remotes.get(id);
      if (!remote) {
        const made = this.create(id, snap);
        made.mesh.setEnabled((p.stealth ?? 0) <= 0);
        made.spirits.set(p.spirit ?? 0);
        this.remotes.set(id, made);
        return;
      }
      // 隠密中の人は、ほかの人からは見えない
      remote.mesh.setEnabled((p.stealth ?? 0) <= 0);
      remote.spirits.set(p.spirit ?? 0);
      const last = remote.buf[remote.buf.length - 1];
      // しばらく止まっていた後は、動き出しが飛ばないよう直前の位置を足す
      if (last && now - last.t > STATE_PATCH_INTERVAL_MS * 2) {
        remote.buf.push({ ...last, t: now - STATE_PATCH_INTERVAL_MS });
      }
      remote.buf.push(snap);
    });

    // いなくなったプレイヤーを消す
    for (const [id, remote] of this.remotes) {
      if (!seen.has(id)) {
        remote.mesh.dispose();
        remote.swing.dispose();
        remote.skillFx.dispose();
        remote.meleeFx.dispose();
        remote.spirits.dispose();
        this.remotes.delete(id);
      }
    }
  }

  /** 毎フレーム呼ぶ（dt は秒） */
  update(now: number, dt: number): void {
    const renderT = now - REMOTE_INTERP_DELAY_MS;
    for (const remote of this.remotes.values()) {
      const { mesh, buf } = remote;
      // 表示する時刻より前の、いらない位置を捨てる
      while (buf.length >= 2 && buf[1]!.t <= renderT) remote.last = buf.shift()!;
      const a = buf[0]!;
      const b = buf[1];
      if (!b || renderT <= a.t) {
        this.place(mesh, a.x, a.z, a.facing);
      } else {
        const k = (renderT - a.t) / (b.t - a.t);
        this.place(mesh, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, lerpAngle(a.facing, b.facing, k));
      }
      if (a.job !== remote.job || a.weaponTier !== remote.weaponTier) {
        remote.job = a.job;
        remote.weaponTier = a.weaponTier;
        remote.avatar.model.setLook(playerLook(a.job, "remote", a.weaponTier));
      }
      const speed = b && renderT > a.t ? a.speed + (b.speed - a.speed) * Math.min(1, (renderT - a.t) / (b.t - a.t)) : a.speed;
      remote.spirits.update(dt);
      remote.avatar.anim.update(dt, { speed, dashing: isDashing(a) && speed > PLAYER_WALK_SPEED, dodging: a.dodging || !!b?.dodging, down: a.down });
      // 表示している時点までに攻撃が増えていたら、攻撃の動きを見せる（魔道士は魔力弾）
      const foot = { x: mesh.position.x, y: mesh.position.y - PLAYER_HEIGHT / 2, z: mesh.position.z };
      if (a.attackCount !== remote.shownAttackCount) {
        remote.shownAttackCount = a.attackCount;
        mesh.rotation.y = a.facing;
        remote.avatar.anim.playAttack(a.job);
        audio.play(ATTACK_SOUND[a.job], { at: { x: foot.x, z: foot.z }, others: true });
        if (isMeleeJob(a.job)) remote.meleeFx.attack(a.job, foot.x, foot.y, foot.z, a.facing);
        else if (a.job === "mage") this.magic.fire("bolt", foot.x, foot.z, a.facing);
        else if (a.job === "hunter") this.magic.fire("arrow", foot.x, foot.z, a.facing);
        else if (a.job === "cleric") this.magic.fire("sonic", foot.x, foot.z, a.facing);
        else remote.swing.play(foot.x, foot.y, foot.z, a.facing);
      }
      if (a.skillCount !== remote.shownSkillCount) {
        remote.shownSkillCount = a.skillCount;
        mesh.rotation.y = a.facing;
        remote.avatar.anim.playSkill(a.job, a.lastSkill);
        playRemoteSkill(a.job, a.lastSkill, { x: foot.x, z: foot.z });
        if (isMeleeJob(a.job)) remote.meleeFx.skill(a.job, a.lastSkill, foot.x, foot.y, foot.z, a.facing);
        else if (a.job === "hunter") {
          if (a.lastSkill === 1) this.magic.fireVolley("rapid", foot.x, foot.z, a.facing, RAPID_SHOTS, RAPID_INTERVAL);
          else this.magic.fire("backstep", foot.x, foot.z, a.facing);
        } else if (a.job === "cleric") this.magic.play(a.lastSkill, foot.x, foot.z);
        else if (a.job !== "mage") remote.skillFx.play(a.lastSkill, foot.x, foot.y, foot.z, a.facing);
        else if (a.lastSkill === 1) this.magic.fire("fireball", foot.x, foot.z, a.facing);
        else this.magic.blink(remote.last.x, remote.last.z, a.x, a.z);
      }
      remote.swing.update(dt);
      remote.skillFx.update(dt);
      remote.meleeFx.update(dt);
    }
  }

  /** その人の、今見えている足元の位置（いなければ null） */
  footOf(id: string): Vector3 | null {
    const remote = this.remotes.get(id);
    if (!remote) return null;
    const p = remote.mesh.position;
    return new Vector3(p.x, p.y - PLAYER_HEIGHT / 2, p.z);
  }

  /** 見えている人の位置（ミニマップの点に使う） */
  *positions(): Iterable<{ x: number; z: number }> {
    for (const r of this.remotes.values()) yield { x: r.mesh.position.x, z: r.mesh.position.z };
  }

  /** 全員を消す（切断したとき） */
  clear(): void {
    for (const remote of this.remotes.values()) {
      remote.mesh.dispose();
      remote.swing.dispose();
      remote.skillFx.dispose();
      remote.meleeFx.dispose();
      remote.spirits.dispose();
    }
    this.remotes.clear();
  }

  private create(id: string, snap: Snapshot): Remote {
    const avatar = createPlayerAvatar(this.scene, `remote-${id}`, snap.job, "remote", snap.weaponTier);
    const mesh = avatar.model.root;
    this.place(mesh, snap.x, snap.z, snap.facing);
    const swing = new SwingEffect(this.scene, `remoteSwing-${id}`);
    const skillFx = new SkillEffects(this.scene, `remote-${id}`);
    const meleeFx = new MeleeEffects(this.scene, `remote-${id}m`);
    const spirits = new SpiritView(this.scene, mesh, `remoteSpirit-${id}`);
    return { mesh, avatar, buf: [snap], last: snap, job: snap.job, weaponTier: snap.weaponTier, swing, skillFx, meleeFx, spirits, shownSkillCount: snap.skillCount, shownAttackCount: snap.attackCount };
  }

  /** 位置と向きを決める。高さは地面に合わせる */
  private place(mesh: Mesh, x: number, z: number, facing: number): void {
    mesh.position.x = x;
    mesh.position.z = z;
    mesh.position.y = this.terrain.standHeight(x, z) + PLAYER_HEIGHT / 2;
    mesh.rotation.y = facing;
  }
}
