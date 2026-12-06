import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { HEIGHTMAP_SIZE, HMP_HEADER_BYTES, readHmpHeader, unpackHeights } from "./index.js";

describe("圧縮した高さデータ", () => {
  it("元の高さデータと 3cm 以内で一致する", () => {
    const hmp = readFileSync(new URL("../../assets/heightmap-01.hmp", import.meta.url));
    const buf = hmp.buffer.slice(hmp.byteOffset, hmp.byteOffset + hmp.byteLength);
    const head = readHmpHeader(buf);
    expect(head.size).toBe(HEIGHTMAP_SIZE);
    const got = unpackHeights(new Uint8Array(gunzipSync(hmp.subarray(HMP_HEADER_BYTES))), head);

    const b = readFileSync(new URL("../../assets/heightmap-01.f32", import.meta.url));
    const orig = new Float32Array(b.buffer, b.byteOffset, HEIGHTMAP_SIZE * HEIGHTMAP_SIZE);
    let worst = 0;
    for (let i = 0; i < orig.length; i++) worst = Math.max(worst, Math.abs(got[i]! - orig[i]!));
    expect(worst).toBeLessThan(0.03);
  });
});
