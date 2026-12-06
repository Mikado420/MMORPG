import { HEIGHTMAP_SIZE } from "@mmorpg/shared";
import heightmapUrl from "../../../assets/heightmap-01.f32?url";

/** 第1大陸の高さデータ（float32・リトルエンディアン）を読み込む */
export async function loadHeightmap(): Promise<Float32Array> {
  const res = await fetch(heightmapUrl);
  if (!res.ok) throw new Error(`高さデータを読み込めません（${res.status}）`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength !== HEIGHTMAP_SIZE * HEIGHTMAP_SIZE * 4) {
    throw new Error("高さデータの大きさが違います");
  }
  return new Float32Array(buf);
}
