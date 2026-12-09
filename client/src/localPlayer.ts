import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import {
  PLAYER_HEIGHT,
  PLAYER_WALK_SPEED,
  SIM_DT,
  SPAWN_X,
  SPAWN_Z,
  STARTER_STATS,
  copyMoveState,
  createMoveState,
  isDashing,
  jobMaxMp,
  allImplementedSkills,
  EXT_SKILL_DEFS,
  slotSkill,
  type JobSkillSave,
  type SkillId,
  moveDirection,
  stepMovement,
  isMeleeJob,
  RAPID_INTERVAL,
  RAPID_SHOTS,
  tryStartJobAttack,
  tryStartExtSkill,
  tryStartJobSkill,
  type ExtSkillId,
  type CombatTarget,
  type JobId,
  type MoveState,
  type PlayerInput,
  type PlayerStateView,
} from "@mmorpg/shared";
import { isAutoAim } from "./settings";
import { audio } from "./audio/audio";
import { ATTACK_SOUND } from "./audio/audioConfig";
import { playSlotSkill } from "./audio/gameSounds";
import { SwingEffect } from "./attackFx";
import { MeleeEffects } from "./meleeFx";
import { SkillEffects } from "./skillFx";
import { SpiritView } from "./spiritFx";
import { TreeSkillEffects } from "./treeSkillFx";
import type { InputState } from "./input";
import type { MagicFx } from "./magicFx";
import { createPlayerAvatar, lerpAngle, playerLook, type PlayerAvatar } from "./playerMesh";
import { NET_VIEW } from "./sceneConfig";
import type { Ground } from "./ground";

/**
 * 自分のキャラ。
 * 入力をすぐ自分の画面に反映し（予測）、同じ入力をサーバーへ送る。
 * サーバーの結果が届いたら、その位置からまだ届いていない入力をやり直す（補正）。
 * 通常攻撃も同じで、攻撃の動きはすぐ見せ、当たったかどうかはサーバーの知らせを待つ。
 */
export class LocalPlayer {
  readonly mesh: Mesh;
  /** 今の計算結果と、1回前の計算結果（表示はこの間を補う） */
  private cur: MoveState;
  private prev: MoveState;
  private accumulator = 0;
  private seq = 0;
  /** 送ったが、まだサーバーの結果に含まれていない入力 */
  private pending: PlayerInput[] = [];
  /** 補正で生じたずれ。少しずつ 0 に戻して、ワープに見えないようにする */
  private offsetX = 0;
  private offsetZ = 0;
  private swing: SwingEffect;
  private skillFx: SkillEffects;
  private treeFx: TreeSkillEffects;
  private spirits: SpiritView;
  /** スキルツリーの新しいスキルの待ち時間の残り（秒。使ったときに始め、server と同じ長さで減る） */
  private treeCd: Record<string, number> = {};
  private meleeFx: MeleeEffects;
  private avatar: PlayerAvatar;
  /** 今の職業（サーバーから届いた値。つながっていないときは剣士）。攻撃・スキルの動きと見た目が変わる */
  job: JobId = "swordsman";
  /** 今の職業のスキルの育て方（server から届く。null なら server につながっていないので、今ある技を全部使える） */
  skills: JobSkillSave | null = null;
  /** 持っている武器の段階（見た目） */
  weaponTier = 0;
  /** HP（サーバーから届いた値。つながっていないときは最大値のまま） */
  hp = STARTER_STATS.maxHp;
  maxHp = STARTER_STATS.maxHp;
  /** レベルと経験値（サーバーから届いた値） */
  level = 1;
  exp = 0;
  /** 倒れているとき、復活までの残り時間（秒）。生きていれば 0 */
  respawnLeft = 0;

  /** MP と、スキルの待ち時間の残り（予測の値。表示に使う） */
  get mp(): number {
    return this.cur.mp;
  }
  get slashCooldownLeft(): number {
    return this.cur.slashCooldownLeft;
  }
  /** 自動ダッシュ中か（カメラの視野を広げる） */
  get dashing(): boolean {
    return isDashing(this.cur) && this.cur.speed > PLAYER_WALK_SPEED;
  }

  /** 今の速さ（m/秒）と、回避中か（走る飾りに使う） */
  get speed(): number {
    return this.cur.speed;
  }
  get dodging(): boolean {
    return this.cur.dodgeTimeLeft > 0;
  }

  get thrustCooldownLeft(): number {
    return this.cur.thrustCooldownLeft;
  }
  /** MP の最大値（職業で変わる。サーバーから届いた値） */
  maxMp = jobMaxMp("swordsman");

  /** 入れない場所の判定（server と同じ式） */
  private walkable = (x: number, z: number, fx?: number, fz?: number): boolean => this.terrain.walkable(x, z, fx, fz);

  /** targets は向きの補正に使う、攻撃できる敵の一覧。start は server の位置が届くまで立っておく場所 */
  constructor(
    scene: Scene,
    private terrain: Ground,
    private targets: () => Iterable<CombatTarget>,
    private magic: MagicFx,
    start = { x: SPAWN_X, z: SPAWN_Z },
  ) {
    this.cur = createMoveState(start.x, start.z);
    this.prev = createMoveState(start.x, start.z);
    this.avatar = createPlayerAvatar(scene, "player", this.job, "self");
    this.mesh = this.avatar.model.root;
    this.swing = new SwingEffect(scene, "selfSwing");
    this.skillFx = new SkillEffects(scene, "self");
    this.treeFx = new TreeSkillEffects(scene, "self");
    this.spirits = new SpiritView(scene, this.mesh, "selfSpirit");
    this.meleeFx = new MeleeEffects(scene, "self");
  }

  /** 足元の位置（表示上） */
  get position() {
    return this.mesh.position;
  }

  /**
   * 毎フレーム呼ぶ。決まった間隔（SIM_DT）ごとに移動を計算する。
   * send があれば、計算に使った入力をサーバーへ送る。
   */
  update(dt: number, input: InputState, cameraAlpha: number, send: ((i: PlayerInput) => void) | null): void {
    this.accumulator += dt;
    while (this.accumulator >= SIM_DT) {
      this.accumulator -= SIM_DT;
      copyMoveState(this.cur, this.prev);
      for (const k of Object.keys(this.treeCd)) this.treeCd[k] = Math.max(0, this.treeCd[k]! - SIM_DT);
      // 倒れている間は、入力を受け付けない（server も無視する）
      const dead = this.hp <= 0;
      // 向きは長さ1。倒し具合（スティックの半分など）は長さにして送る（server が速さを決める）
      const tilt = Math.min(1, Math.hypot(input.forward, input.right));
      const unit = dead ? { x: 0, z: 0 } : moveDirection(input.forward, input.right, cameraAlpha);
      const dir = { x: unit.x * tilt, z: unit.z * tilt };
      // 蔦に拘束されているあいだは、攻撃もスキルも使えない（スペースは振りほどくのに使う。server も同じ）
      const held = this.cur.holdLeft > 0;
      const dodge = input.consumeDodge() && !dead && !held;
      const cmd: PlayerInput = { seq: ++this.seq, mx: dir.x, mz: dir.z, dodge };
      stepMovement(this.cur, cmd, SIM_DT, this.walkable);
      // スキルも同じ。使えるときだけ送る（MP・待ち時間は server と同じ計算）
      const skill = input.consumeSkill();
      const aim = isAutoAim();
      this.cur.autoAim = aim;
      const fromX = this.cur.x;
      const fromZ = this.cur.z;
      // 送るのは枠の番号。動きは枠にあるスキルで決まる（server も同じ）
      const charge = skill !== 0 ? input.consumeCharge() : 0;
      const slot = skill !== 0 ? slotSkill(this.job, this.activeSkills(), skill - 1) : null;
      const impl = slot?.impl ?? null;
      if (!dead && !held && impl && tryStartJobSkill(this.job, this.cur, impl, this.targets(), this.walkable)) {
        cmd.skill = skill;
        this.showSkill(impl, fromX, fromZ);
        if (slot) playSlotSkill(this.job, slot);
        this.prev.facing = this.cur.facing;
      } else if (!dead && !held && slot?.ext && tryStartExtSkill(this.cur, slot.ext, this.treeCd[slot.ext] ?? 0, this.targets(), this.walkable)) {
        // 新しいスキル：待ち時間は client で数える（server も同じ長さで数える）
        cmd.skill = skill;
        if (charge > 0) cmd.charge = charge;
        this.treeCd[slot.ext] = EXT_SKILL_DEFS[slot.ext].cooldown;
        this.showExtSkill(slot.ext);
        playSlotSkill(this.job, slot);
        this.prev.facing = this.cur.facing;
      }
      // 攻撃できるときだけ攻撃を送る（待ち時間はサーバーと同じ計算なので、ふつうは食い違わない）
      if (input.consumeAttack() && !dead && !held && tryStartJobAttack(this.job, this.cur, this.targets())) {
        cmd.attack = true;
        this.showAttack();
        // 攻撃の向きはすぐ見せる（向きの補正で振り向くとき、補間でゆっくり回らないように）
        this.prev.facing = this.cur.facing;
      }
      if (!aim) cmd.aim = false;
      if (send) {
        this.pending.push(cmd);
        send(cmd);
      }
    }
    if (!send) this.pending.length = 0;

    const decay = Math.exp(-NET_VIEW.correctionSharpness * dt);
    this.offsetX *= decay;
    this.offsetZ *= decay;

    const a = this.accumulator / SIM_DT;
    this.mesh.position.x = this.prev.x + (this.cur.x - this.prev.x) * a + this.offsetX;
    this.mesh.position.z = this.prev.z + (this.cur.z - this.prev.z) * a + this.offsetZ;
    // 地面の高さに沿って歩く（足元の高さ＋体の半分）
    this.mesh.position.y = this.terrain.standHeight(this.mesh.position.x, this.mesh.position.z) + PLAYER_HEIGHT / 2;
    this.mesh.rotation.y = lerpAngle(this.prev.facing, this.cur.facing, a);
    // 実際に進んだ速さで足を運ぶ（壁に当たって止まっているときは足踏みしない）
    const moved = Math.hypot(this.cur.x - this.prev.x, this.cur.z - this.prev.z) / SIM_DT;
    this.avatar.anim.update(dt, { speed: Math.min(moved, this.cur.speed), dashing: this.dashing, dodging: this.cur.dodgeTimeLeft > 0, down: this.hp <= 0 });
    this.swing.update(dt);
    this.skillFx.update(dt);
    this.treeFx.update(dt);
    this.spirits.update(dt);
    this.meleeFx.update(dt);
  }

  /** 通常攻撃の動きをすぐ見せる（剣士は斬撃、魔道士は魔力弾） */
  private showAttack(): void {
    const { x, z, facing } = this.cur;
    this.avatar.anim.playAttack(this.job);
    audio.play(ATTACK_SOUND[this.job]);
    if (isMeleeJob(this.job)) this.meleeFx.attack(this.job, x, this.terrain.standHeight(x, z), z, facing);
    else if (this.job === "mage") this.magic.fire("bolt", x, z, facing);
    else if (this.job === "hunter") this.magic.fire("arrow", x, z, facing);
    else if (this.job === "cleric") this.magic.fire("sonic", x, z, facing);
    else this.swing.play(x, this.terrain.standHeight(x, z), z, facing);
  }

  private stealthShown = false;
  private offline: { job: JobId; skills: JobSkillSave } | null = null;

  /** 今使う育て方（server につながっていないときは、今ある技を全部） */
  activeSkills(): JobSkillSave {
    if (this.skills) return this.skills;
    if (this.offline?.job !== this.job) this.offline = { job: this.job, skills: allImplementedSkills(this.job) };
    return this.offline.skills;
  }

  /** スキルツリーの新しいスキルの動きをすぐ見せる */
  private showExtSkill(id: ExtSkillId): void {
    const { x, z, facing } = this.cur;
    this.avatar.anim.playSkill(this.job, 1);
    this.treeFx.play(id, x, this.terrain.standHeight(x, z), z, facing);
  }

  /** 新しいスキルの待ち時間の残り（秒） */
  treeCooldownLeft(id: ExtSkillId): number {
    return this.treeCd[id] ?? 0;
  }

  /** スキルの動きをすぐ見せる（剣士は斬撃、魔道士は火球・瞬間移動。fromX・fromZ は使う前の位置） */
  private showSkill(skill: SkillId, fromX: number, fromZ: number): void {
    const { x, z, facing } = this.cur;
    this.avatar.anim.playSkill(this.job, skill);
    if (isMeleeJob(this.job)) {
      this.meleeFx.skill(this.job, skill, x, this.terrain.standHeight(x, z), z, facing);
      // 跳躍斬り・回り込みは、補間でゆっくり動かさず、すぐ着いたことにする
      if (skill === 2) {
        this.prev.x = x;
        this.prev.z = z;
      }
    } else if (this.job === "hunter") {
      if (skill === 1) this.magic.fireVolley("rapid", x, z, facing, RAPID_SHOTS, RAPID_INTERVAL);
      else {
        this.magic.fire("backstep", x, z, facing);
        this.prev.x = x;
        this.prev.z = z;
      }
    } else if (this.job === "cleric") this.magic.play(skill, x, z);
    else if (this.job !== "mage") this.skillFx.play(skill, x, this.terrain.standHeight(x, z), z, facing);
    else if (skill === 1) this.magic.fire("fireball", x, z, facing);
    else {
      this.magic.blink(fromX, fromZ, x, z);
      // 瞬間移動は、補間でゆっくり動かさず、すぐ着いたことにする
      this.prev.x = x;
      this.prev.z = z;
    }
  }

  /** サーバーから自分の状態が届いたら呼ぶ */
  reconcile(server: PlayerStateView): void {
    // 隠密中は自分の姿を薄くする（自分には見える）
    const hidden = (server.stealth ?? 0) > 0;
    if (hidden !== this.stealthShown) {
      this.stealthShown = hidden;
      for (const m of this.mesh.getChildMeshes()) m.visibility = hidden ? 0.35 : 1;
    }
    this.spirits.set(server.spirit ?? 0);
    const tier = server.weaponTier ?? 0;
    if (server.job !== this.job || tier !== this.weaponTier) {
      this.job = server.job;
      this.weaponTier = tier;
      this.avatar.model.setLook(playerLook(this.job, "self", tier));
    }
    this.maxMp = server.maxMp;
    this.hp = server.hp;
    this.maxHp = server.maxHp;
    this.level = server.level;
    this.exp = server.exp;
    this.respawnLeft = server.respawnLeft;
    const ack = server.lastSeq ?? 0;
    while (this.pending.length > 0 && this.pending[0]!.seq <= ack) this.pending.shift();

    const oldX = this.cur.x;
    const oldZ = this.cur.z;
    copyMoveState(server, this.cur);
    for (const cmd of this.pending) {
      stepMovement(this.cur, cmd, SIM_DT, this.walkable);
      this.cur.autoAim = cmd.aim !== false;
      const slot = cmd.skill ? slotSkill(this.job, this.activeSkills(), cmd.skill - 1) : null;
      if (slot?.impl) tryStartJobSkill(this.job, this.cur, slot.impl, this.targets(), this.walkable);
      else if (slot?.ext) tryStartExtSkill(this.cur, slot.ext, 0, this.targets(), this.walkable);
      if (cmd.attack) tryStartJobAttack(this.job, this.cur, this.targets());
    }

    const dx = oldX - this.cur.x;
    const dz = oldZ - this.cur.z;
    if (Math.hypot(dx, dz) > NET_VIEW.snapDistance) {
      // 大きくずれたら一気に直す（最初の入室など）
      this.offsetX = 0;
      this.offsetZ = 0;
      copyMoveState(this.cur, this.prev);
      return;
    }
    // 見た目の位置が変わらないよう、ずれを offset に移す
    this.offsetX += dx;
    this.offsetZ += dz;
    this.prev.x -= dx;
    this.prev.z -= dz;
  }
}
