import { describe, expect, it } from "vitest";
import {
  TRANSFER_CODE_ALPHABET,
  TRANSFER_CODE_LENGTH,
  formatTransferCode,
  normalizeTransferCode,
  transferCodeFromBytes,
} from "./transfer.js";

describe("引き継ぎコードの形", () => {
  it("乱数から、決まった文字だけの12文字を作る", () => {
    const bytes = Array.from({ length: TRANSFER_CODE_LENGTH }, (_, i) => i * 37);
    const code = transferCodeFromBytes(bytes);
    expect(code).toHaveLength(TRANSFER_CODE_LENGTH);
    for (const c of code) expect(TRANSFER_CODE_ALPHABET).toContain(c);
    expect(transferCodeFromBytes(bytes)).toBe(code);
    expect(() => transferCodeFromBytes([1, 2, 3])).toThrow();
  });

  it("見間違えやすい文字（I・O・0・1）は使わない", () => {
    for (const c of "IO01") expect(TRANSFER_CODE_ALPHABET).not.toContain(c);
    expect(TRANSFER_CODE_ALPHABET).toHaveLength(32);
  });

  it("4文字ごとに区切って見せ、区切り・空白・小文字のまま入れても読める", () => {
    const code = "ABCDEFGHJKLM";
    expect(formatTransferCode(code)).toBe("ABCD-EFGH-JKLM");
    expect(normalizeTransferCode("abcd-efgh-jklm")).toBe(code);
    expect(normalizeTransferCode(" ABCD EFGH JKLM ")).toBe(code);
  });

  it("長さや文字が違うものは null", () => {
    expect(normalizeTransferCode("ABCDEFGHJKL")).toBeNull();
    expect(normalizeTransferCode("ABCDEFGHJKLMN")).toBeNull();
    expect(normalizeTransferCode("ABCDEFGHJKL0")).toBeNull();
    expect(normalizeTransferCode("ABCDEFGHJKL!")).toBeNull();
    expect(normalizeTransferCode(123)).toBeNull();
    expect(normalizeTransferCode("A".repeat(100))).toBeNull();
  });
});
