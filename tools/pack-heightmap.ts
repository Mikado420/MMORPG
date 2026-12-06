// 高さデータ（float32・約4MB）を、スマホで速く読める小さな形式（.hmp）に変換する
// 使い方：npx tsx tools/pack-heightmap.ts
// 形式：ヘッダ16バイト（"HMP1"、最小値 float32、刻み float32、マス数 uint32）＋ gzip 圧縮した本体。
// 本体は、各マスの高さを刻みで丸めた整数にして、左のマスとの差を上位バイト列→下位バイト列の順に並べたもの
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const SIZE = 1000;
const STEP = 0.05; // 高さの刻み[m]。誤差は最大でこの半分（2.5cm）
const src = new URL("../assets/heightmap-01.f32", import.meta.url);
const dst = new URL("../assets/heightmap-01.hmp", import.meta.url);

const b = readFileSync(src);
const f = new Float32Array(b.buffer, b.byteOffset, SIZE * SIZE);
let min = Infinity;
for (const v of f) if (v < min) min = v;

const q = new Int32Array(SIZE * SIZE);
for (let i = 0; i < q.length; i++) q[i] = Math.round((f[i]! - min) / STEP);

const hi = new Uint8Array(q.length);
const lo = new Uint8Array(q.length);
for (let r = 0; r < SIZE; r++) {
  for (let c = 0; c < SIZE; c++) {
    const i = r * SIZE + c;
    const prev = c > 0 ? q[i - 1]! : r > 0 ? q[i - SIZE]! : 0;
    const d = (q[i]! - prev) & 0xffff;
    hi[i] = d >> 8;
    lo[i] = d & 255;
  }
}

const head = Buffer.alloc(16);
head.write("HMP1", 0, "ascii");
head.writeFloatLE(min, 4);
head.writeFloatLE(STEP, 8);
head.writeUInt32LE(SIZE, 12);
const body = gzipSync(Buffer.concat([hi, lo]), { level: 9 });
writeFileSync(dst, Buffer.concat([head, body]));
console.log(`書き出しました：${16 + body.length} バイト`);
