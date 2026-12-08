import { describe, expect, it } from "vitest";
import { MAP_PLACES, STELE_IDS, findablePlacesNear, isFindableId, visiblePlaces } from "./index.js";

describe("大きな地図の場所", () => {
  it("id が重ならない。町は石碑の数だけあり、最初から出る", () => {
    expect(new Set(MAP_PLACES.map((p) => p.id)).size).toBe(MAP_PLACES.length);
    const towns = MAP_PLACES.filter((p) => p.kind === "town");
    expect(towns).toHaveLength(STELE_IDS.length);
    expect(towns.every((p) => p.always)).toBe(true);
  });

  it("見つけたものだけが出る（町は最初から）", () => {
    const sight = MAP_PLACES.find((p) => p.kind === "sight")!;
    expect(visiblePlaces([]).some((p) => p.id === sight.id)).toBe(false);
    expect(visiblePlaces([sight.id]).some((p) => p.id === sight.id)).toBe(true);
    expect(visiblePlaces([]).filter((p) => p.kind === "town")).toHaveLength(STELE_IDS.length);
  });

  it("近づくと見つかる。町は見つける対象でない", () => {
    const sight = MAP_PLACES.find((p) => p.kind === "sight")!;
    expect(findablePlacesNear(sight.x + 3, sight.z)).toContain(sight.id);
    expect(isFindableId("stele_capital")).toBe(false);
    expect(isFindableId(sight.id)).toBe(true);
  });
});
