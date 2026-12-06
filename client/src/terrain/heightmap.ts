import { HMP_HEADER_BYTES, HEIGHTMAP_SIZE, readHmpHeader, unpackHeights } from "@mmorpg/shared";
import heightmapUrl from "../../../assets/heightmap-01.hmp?url";

/**
 * 第1大陸の高さデータを読み込む。
 * 小さく圧縮した形式（.hmp。作り方は tools/pack-heightmap.ts）を読み、高さ[m]に戻す
 */
export async function loadHeightmap(): Promise<Float32Array> {
  const res = await fetch(heightmapUrl);
  if (!res.ok) throw new Error(`高さデータを読み込めません（${res.status}）`);
  const buf = await res.arrayBuffer();
  const head = readHmpHeader(buf);
  if (head.size !== HEIGHTMAP_SIZE) throw new Error("高さデータの大きさが違います");
  const stream = new Blob([buf.slice(HMP_HEADER_BYTES)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return unpackHeights(new Uint8Array(await new Response(stream).arrayBuffer()), head);
}
