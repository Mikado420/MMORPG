import { describe, expect, it } from "vitest";
import { DAY_CYCLE_MS, DAY_LENGTH_MS, DAY_TWILIGHT_MS, dayPhase, daylight, isNight } from "./dayNight.js";

describe("昼と夜", () => {
  it("昼32分・夜16分で、48分ごとに巡る", () => {
    expect(dayPhase(0)).toBe("day");
    expect(dayPhase(10 * 60_000)).toBe("day");
    expect(dayPhase(DAY_LENGTH_MS - 1000)).toBe("dusk");
    expect(dayPhase(DAY_LENGTH_MS + 60_000)).toBe("night");
    expect(dayPhase(DAY_CYCLE_MS - 1000)).toBe("dawn");
    expect(dayPhase(DAY_CYCLE_MS * 5 + 1000)).toBe("day");
    expect(isNight(DAY_LENGTH_MS + 5 * 60_000)).toBe(true);
    expect(isNight(5 * 60_000)).toBe(false);
  });
  it("夕方は2分かけて暗くなり、朝は2分かけて明るくなる", () => {
    const duskStart = DAY_LENGTH_MS - DAY_TWILIGHT_MS;
    expect(daylight(duskStart)).toBe(1);
    expect(daylight(duskStart + DAY_TWILIGHT_MS / 2)).toBeCloseTo(0.5, 5);
    expect(daylight(DAY_LENGTH_MS)).toBe(0);
    const dawnStart = DAY_CYCLE_MS - DAY_TWILIGHT_MS;
    expect(daylight(dawnStart)).toBe(0);
    expect(daylight(dawnStart + DAY_TWILIGHT_MS / 2)).toBeCloseTo(0.5, 5);
    expect(daylight(DAY_CYCLE_MS)).toBe(1);
    let prev = 1;
    for (let t = duskStart; t <= DAY_LENGTH_MS; t += 10_000) {
      expect(daylight(t)).toBeLessThanOrEqual(prev);
      prev = daylight(t);
    }
  });
});
