import { visiblePlaces, type MapPlace } from "@mmorpg/shared";
import { buildMapImage } from "./mapImage";

/** ミニマップと大きな地図が分け合う、地形の絵と、見つけた場所の一覧 */
export class MapData {
  /** 大陸全体の上からの絵（北が上） */
  readonly image: HTMLCanvasElement;
  private found: readonly string[] = [];
  /** 見つけた場所が変わったとき呼ばれる（新しく見つけた場所を渡す） */
  onFound: (fresh: MapPlace[]) => void = () => {};

  constructor(heights: Float32Array) {
    this.image = buildMapImage(heights);
  }

  /** server から届いた、見つけた場所の一覧を入れる。最初の届き（入室）は、新しい発見として知らせない */
  setFound(ids: readonly string[], first: boolean): void {
    const before = new Set(this.found);
    this.found = ids;
    if (first) return;
    const fresh = this.places().filter((p) => !p.always && !before.has(p.id));
    if (fresh.length > 0) this.onFound(fresh);
  }

  /** 地図に出す場所（町・石碑と、見つけたもの） */
  places(): MapPlace[] {
    return visiblePlaces(this.found);
  }

  get foundCount(): number {
    return this.found.length;
  }
}
