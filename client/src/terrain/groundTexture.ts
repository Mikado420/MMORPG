import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import { GROUND_TEX } from "./groundConfig";

/**
 * 地面の模様の画像をコードで作る（外の素材は使わない）。繰り返し貼ってもつなぎ目が出ないように、
 * ノイズは端でつながる作りにしてある。4つのチャンネルに別々の模様を入れる：
 * R 草（細かい筋と、むらのある塊）、G 土（粒と小石）、B 岩（ひびの入った塊）、A 石畳（石の並びと目地）
 */

/** 同じ番号なら同じ 0〜1 の値（格子の点ごとの乱数） */
function lattice(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 端でつながる値のノイズ。fx・fy は 1 辺あたりの格子の数 */
function noise(u: number, v: number, fx: number, fy: number, seed: number): number {
  const x = u * fx;
  const y = v * fy;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const tx = x - ix;
  const ty = y - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const at = (a: number, b: number) => lattice(((a % fx) + fx) % fx, ((b % fy) + fy) % fy, seed);
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
  const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

function fbm(u: number, v: number, base: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const f = base * 2 ** o;
    sum += noise(u, v, f, f, seed + o) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function grassValue(u: number, v: number): number {
  const blades = noise(u, v, 48, 32, 1); // 細かい草のむら
  const clumps = fbm(u, v, 6, 3, 2);
  return clamp01(0.15 + blades * 0.4 + clumps * 0.6 - 0.08);
}

function dirtValue(u: number, v: number): number {
  const base = fbm(u, v, 8, 4, 10);
  const grain = noise(u, v, 96, 96, 11);
  const pebble = noise(u, v, 24, 24, 12) > 0.82 ? 0.28 : 0;
  return clamp01(base * 0.7 + grain * 0.3 + pebble - 0.1);
}

function rockValue(u: number, v: number): number {
  const ridged = 1 - Math.abs(fbm(u, v, 5, 4, 20) * 2 - 1);
  const fine = noise(u, v, 48, 48, 21);
  return clamp01(ridged * 0.75 + fine * 0.25 - 0.08);
}

function cobbleValue(u: number, v: number): number {
  const n = 4; // 1枚の画像に石が 4 x 4
  const gx = u * n;
  const gy = v * n;
  const row = Math.floor(gy);
  // 段ごとに半分ずらして、れんがのように並べる
  const x = gx + (row % 2) * 0.5;
  const cx = Math.floor(x);
  const fx = x - cx;
  const fy = gy - row;
  const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
  const mortar = clamp01(edge / 0.09);
  const tone = 0.45 + lattice(((cx % n) + n) % n, row % n, 30) * 0.4;
  return clamp01(mortar * tone + 0.05 + noise(u, v, 64, 64, 31) * 0.12);
}

/** 模様の画像を作る（ミップマップ付き。遠くでは自然にぼやける） */
export function createGroundTexture(scene: Scene, anisotropy: number): RawTexture {
  const size = GROUND_TEX.size;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = (y * size + x) * 4;
      data[i] = grassValue(u, v) * 255;
      data[i + 1] = dirtValue(u, v) * 255;
      data[i + 2] = rockValue(u, v) * 255;
      data[i + 3] = cobbleValue(u, v) * 255;
    }
  }
  const tex = RawTexture.CreateRGBATexture(data, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = anisotropy;
  return tex;
}
