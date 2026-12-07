import { CAVE_JOIN_WINDOW_MS, caveIdFor, dungeonMaxPlayers, type DungeonId } from "@mmorpg/shared";

/** 開いている洞窟1つぶん */
interface OpenCave {
  dungeon: DungeonId;
  /** あとから入ってよい人（開いたとき、入口のそばにいた人）の合言葉 */
  invited: Set<string>;
  /** 入った人の合言葉 */
  members: Set<string>;
  openedAt: number;
}

/**
 * 外の部屋が覚えておく、開いている洞窟の一覧（メモリだけ。消えても、次に入る人は新しい洞窟を開くだけ）。
 * 洞窟は入った人たちだけの専用の空間：開いたときに入口のそばにいた仲間だけが、あとから同じ洞窟に入れる
 */
export class CaveRegistry {
  private caves = new Map<string, OpenCave>();

  constructor(private newId: () => string = () => crypto.randomUUID()) {}

  /**
   * token の人が入る、そのダンジョンの洞窟を決める。招かれている開いた洞窟（満員でない）があればそこ、なければ新しく開く。
   * nearby は今入口のそばにいる人の合言葉（新しく開くとき、あとから入ってよい仲間になる）
   */
  pick(token: string, nearby: readonly string[], now: number, dungeon: DungeonId = "d1"): string {
    this.prune(now);
    for (const [id, cave] of this.caves) {
      if (cave.dungeon !== dungeon || !cave.invited.has(token)) continue;
      if (cave.members.has(token) || cave.members.size < dungeonMaxPlayers(dungeon)) {
        cave.members.add(token);
        return id;
      }
    }
    const id = caveIdFor(dungeon, this.newId());
    this.caves.set(id, { dungeon, invited: new Set([token, ...nearby]), members: new Set([token]), openedAt: now });
    return id;
  }

  /** 洞窟から誰もいなくなった（洞窟の部屋が片付けた）。もうその洞窟には入れない */
  close(id: string): void {
    this.caves.delete(id);
  }

  has(id: string): boolean {
    return this.caves.has(id);
  }

  get size(): number {
    return this.caves.size;
  }

  /** 開いてから時間が経ちすぎた洞窟は忘れる（知らせが届かなかったときのため） */
  private prune(now: number): void {
    for (const [id, cave] of this.caves) {
      if (now - cave.openedAt > CAVE_JOIN_WINDOW_MS) this.caves.delete(id);
    }
  }
}
