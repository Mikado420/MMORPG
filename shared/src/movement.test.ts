import { describe, expect, it } from "vitest";
import { moveDirection } from "./index.js";

describe("moveDirection", () => {
  it("入力なしなら動かない", () => {
    expect(moveDirection(0, 0, 1.2)).toEqual({ x: 0, z: 0 });
  });

  it("alpha=-π/2（+z を向く）で前に進むと +z", () => {
    const d = moveDirection(1, 0, -Math.PI / 2);
    expect(d.x).toBeCloseTo(0);
    expect(d.z).toBeCloseTo(1);
  });

  it("alpha=-π/2 で右に進むと +x", () => {
    const d = moveDirection(0, 1, -Math.PI / 2);
    expect(d.x).toBeCloseTo(1);
    expect(d.z).toBeCloseTo(0);
  });

  it("斜め入力でも長さは1", () => {
    const d = moveDirection(1, 1, 0.7);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
  });
});
