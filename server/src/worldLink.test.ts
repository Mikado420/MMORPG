import type { PlayerSave } from "@mmorpg/shared";
import { describe, expect, it, vi } from "vitest";
import { WorldLink, type WorldApi } from "./worldLink.js";

// 外の部屋の代わりに、呼び出しを記録して、決めたとおりに答える・失敗する偽物を使う

const save = (n: number) => ({ name: `s${n}` }) as unknown as PlayerSave;

function fake(handlers: Partial<Record<"caveSave" | "caveRelease" | "caveCheckout", (...a: never[]) => unknown>>) {
  const calls: string[] = [];
  const stub = new Proxy(
    {},
    {
      get: (_t, key: string) => async (...args: unknown[]) => {
        const s = args[2] as { name?: string } | undefined;
        calls.push(`${key}:${s?.name ?? ""}`);
        const h = handlers[key as "caveSave"];
        if (!h) throw new Error("no handler");
        return (h as (...a: unknown[]) => unknown)(...args);
      },
    },
  ) as unknown as WorldApi;
  return { link: new WorldLink(() => stub, { attempts: 3, delayMs: 1 }), calls };
}

describe("外の部屋への呼び出し（洞窟から）", () => {
  it("届かなかったら、やり直して届ける", async () => {
    let n = 0;
    const { link, calls } = fake({
      caveRelease: () => {
        if (++n < 3) throw new Error("外の部屋が再起動中");
        return true;
      },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await link.release("t", "c", save(1), true)).toBe("ok");
    expect(calls).toHaveLength(3);
  });

  it("決まった回数やり直しても届かなければ failed。預け先が違えば denied（やり直さない）", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const down = fake({
      caveSave: () => {
        throw new Error("down");
      },
    });
    expect(await down.link.save("t", "c", save(1))).toBe("failed");
    expect(down.calls).toHaveLength(3);
    const denied = fake({ caveSave: () => false, caveRelease: () => false });
    expect(await denied.link.save("t", "c", save(1))).toBe("denied");
    expect(await denied.link.release("t", "c", save(2), false)).toBe("denied");
    expect(denied.calls).toHaveLength(2);
  });

  it("同じ合言葉の呼び出しは送った順に届き、順番待ちの保存はいちばん新しい記録にまとまる", async () => {
    const order: string[] = [];
    let gate!: () => void;
    const first = new Promise<void>((r) => (gate = r));
    const { link, calls } = fake({
      caveSave: async (...a: never[]) => {
        const name = (a[2] as unknown as { name: string }).name;
        order.push(name);
        if (name === "s1") await first;
        return true;
      },
      caveRelease: () => {
        order.push("release");
        return true;
      },
    });
    const p1 = link.save("t", "c", save(1));
    await new Promise((r) => setTimeout(r, 5));
    // 1つめが終わらないうちに来た保存は、1つにまとまる（古い s2 は送られず、s4 だけが届く）
    const p2 = link.save("t", "c", save(2));
    const p3 = link.save("t", "c", save(3));
    const p4 = link.save("t", "c", save(4));
    expect(p2).toBe(p3);
    expect(p3).toBe(p4);
    const rel = link.release("t", "c", save(5), false);
    gate();
    expect(await Promise.all([p1, p2, rel])).toEqual(["ok", "ok", "ok"]);
    expect(order).toEqual(["s1", "s4", "release"]);
    expect(calls).toHaveLength(3);
  });

  it("flush は、送りかけの呼び出しが全部届くまで待つ", async () => {
    let done = false;
    const { link } = fake({
      caveRelease: async () => {
        await new Promise((r) => setTimeout(r, 20));
        done = true;
        return true;
      },
    });
    void link.release("t", "c", save(1), false);
    await link.flush("t");
    expect(done).toBe(true);
  });
});
