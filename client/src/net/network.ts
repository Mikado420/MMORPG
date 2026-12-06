import { Client, type Room } from "@colyseus/sdk";
import {
  CONNECT_TIMEOUT_MS,
  MSG_INPUT,
  WORLD_ROOM_NAME,
  type PlayerInput,
  type WorldStateView,
} from "@mmorpg/shared";

/**
 * 接続の状態
 * - offline：接続先がない（1人で動かす）
 * - connecting：接続中
 * - online：接続できた
 * - failed：接続できなかった、または切れた
 */
export type NetStatus = "offline" | "connecting" | "online" | "failed";

/** サーバーとのやりとりをまとめる */
export class Network {
  status: NetStatus = "offline";
  /** 状態が変わったときに呼ばれる */
  onStatusChange: (status: NetStatus) => void = () => {};
  /** サーバーから全員の状態が届いたときに呼ばれる */
  onState: (state: WorldStateView, selfId: string) => void = () => {};
  private room: Room | null = null;

  get online(): boolean {
    return this.status === "online";
  }

  async connect(url: string): Promise<void> {
    this.setStatus("connecting");
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      this.setStatus("failed");
    }, CONNECT_TIMEOUT_MS);

    try {
      const room = await new Client(url).joinOrCreate(WORLD_ROOM_NAME);
      clearTimeout(timer);
      if (timedOut) {
        // 待つのをやめた後に入れても使わない
        void room.leave();
        return;
      }
      this.attach(room);
    } catch (e) {
      clearTimeout(timer);
      console.warn("[network] 接続できませんでした", e);
      this.setStatus("failed");
    }
  }

  sendInput(input: PlayerInput): void {
    this.room?.send(MSG_INPUT, input);
  }

  private attach(room: Room): void {
    this.room = room;
    room.onStateChange((state) => this.onState(state as WorldStateView, room.sessionId));
    room.onLeave((code) => {
      console.warn(`[network] 切断されました code=${code}`);
      this.room = null;
      this.setStatus("failed");
    });
    this.setStatus("online");
  }

  private setStatus(status: NetStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.onStatusChange(status);
  }
}
