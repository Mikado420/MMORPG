import { HMP_HEADER_BYTES, HEIGHTMAP_SIZE, readHmpHeader, unpackHeights } from "@mmorpg/shared";
import heightmap from "../../assets/heightmap-01.hmp";

/**
 * 第1大陸の高さデータを読み込む（client と同じ .hmp。作り方は tools/pack-heightmap.ts）。
 * 解凍は非同期なので、部屋ができたときに1回だけ呼ぶ
 */
export async function loadHeights(): Promise<Float32Array> {
  const head = readHmpHeader(heightmap);
  if (head.size !== HEIGHTMAP_SIZE) throw new Error("高さデータの大きさが違います");
  const stream = new Blob([heightmap.slice(HMP_HEADER_BYTES)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return unpackHeights(new Uint8Array(await new Response(stream).arrayBuffer()), head);
}
