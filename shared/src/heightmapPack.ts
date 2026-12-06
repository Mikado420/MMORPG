/** 圧縮した高さデータ（.hmp。作り方は tools/pack-heightmap.ts）の、ヘッダの長さ */
export const HMP_HEADER_BYTES = 16;

export interface HmpHeader {
  min: number;
  step: number;
  size: number;
}

/** .hmp 全体の先頭から、ヘッダを読む */
export function readHmpHeader(buf: ArrayBuffer): HmpHeader {
  const view = new DataView(buf, 0, HMP_HEADER_BYTES);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== "HMP1") throw new Error("高さデータの形式が違います");
  return { min: view.getFloat32(4, true), step: view.getFloat32(8, true), size: view.getUint32(12, true) };
}

/** gzip を解いたあとの本体（上位バイト列→下位バイト列。左のマスとの差）から、高さ[m]に戻す */
export function unpackHeights(raw: Uint8Array, { min, step, size }: HmpHeader): Float32Array {
  const n = size * size;
  if (raw.length !== n * 2) throw new Error("高さデータの大きさが違います");
  const out = new Float32Array(n);
  const q = new Int32Array(n);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      const prev = c > 0 ? q[i - 1]! : r > 0 ? q[i - size]! : 0;
      q[i] = prev + ((((raw[i]! << 8) | raw[n + i]!) << 16) >> 16);
      out[i] = min + q[i]! * step;
    }
  }
  return out;
}
