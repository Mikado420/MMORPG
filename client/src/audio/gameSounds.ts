import { ENEMY_DEFS, ENEMY_SOUND, extSkillSound, implSkillSound, onSuspensionBridge, type EnemyKind, type JobId, type SkillId, type SlotSkill } from "@mmorpg/shared";
import { audio, type PlayOpts } from "./audio";
import { BRIDGE_STEP_M } from "./audioConfig";

/** 自分のスキルの音（枠のスキルがどちらの種類でも） */
export function playSlotSkill(job: JobId, slot: SlotSkill, o: PlayOpts = {}): void {
  const id = slot.impl !== undefined ? implSkillSound(job, slot.impl) : extSkillSound(job, slot.ext);
  if (id) audio.play(id, o);
}

/** ほかのプレイヤーのスキルの音（今ある2つの技。at は足元の位置） */
export function playRemoteSkill(job: JobId, skill: SkillId, at: { x: number; z: number }): void {
  const id = implSkillSound(job, skill);
  if (id) audio.play(id, { at, others: true });
}

/** 敵の声。構え・突進のとき鳴らす（ボスの構えには知らせの音も重ねる）。倒れたときは低く鳴らす */
export function playEnemyVoice(kind: EnemyKind, at: { x: number; z: number }, phase: "windup" | "attack" | "down"): void {
  const voice = ENEMY_SOUND[kind];
  if (phase === "down") {
    audio.play(voice, { at, pitch: 0.7, vol: 0.9 });
    return;
  }
  audio.play(voice, { at });
  if (phase === "windup" && ENEMY_DEFS[kind].boss) audio.play("bossAlert", { at });
}

/** 毎フレーム、自分の位置と状態から鳴る音（聞く位置の知らせ・倒れた／生き返った・吊り橋の板） */
export class SelfSounds {
  private wasDown = false;
  private last: { x: number; z: number } | null = null;
  private walked = 0;

  update(x: number, z: number, down: boolean): void {
    audio.setListener(x, z);
    if (down !== this.wasDown) audio.play(down ? "down" : "revive");
    this.wasDown = down;
    // 吊り橋の上を歩いた距離が一定になるたびに、板の音を鳴らす
    if (onSuspensionBridge(x, z) && this.last) {
      this.walked += Math.hypot(x - this.last.x, z - this.last.z);
      if (this.walked >= BRIDGE_STEP_M) {
        this.walked = 0;
        audio.play("plank");
      }
    } else this.walked = 0;
    this.last = { x, z };
  }
}
