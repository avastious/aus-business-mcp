import { describe, expect, it } from "vitest";
import { formatAbn, validateAbn } from "../src/validation/abn.js";

describe("validateAbn", () => {
  it.each([
    "51824753556", // ATO's published example ABN
    "33051775556",
    "53004085616",
    "49004028077",
  ])("accepts the known-valid ABN %s", (abn) => {
    const result = validateAbn(abn);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.abn).toBe(abn);
  });

  it.each([
    ["51 824 753 556", "51824753556"],
    ["51-824-753-556", "51824753556"],
    ["  51 824-753 556 ", "51824753556"],
    ["51–824–753–556", "51824753556"], // en dashes pasted from a document
  ])("accepts spaces and dashes in %j", (input, digits) => {
    const result = validateAbn(input);
    expect(result).toEqual({ valid: true, abn: digits, formatted: "51 824 753 556" });
  });

  it("rejects a single mistyped digit", () => {
    const result = validateAbn("51824753557");
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/checksum/i);
  });

  it("rejects two swapped digits", () => {
    expect(validateAbn("15824753556").valid).toBe(false);
  });

  it.each(["11111111111", "12345678901", "99999999999"])("rejects %s", (abn) => {
    expect(validateAbn(abn).valid).toBe(false);
  });

  it("rejects the wrong length", () => {
    const short = validateAbn("5182475355");
    const long = validateAbn("518247535560");
    expect(short.valid).toBe(false);
    expect(long.valid).toBe(false);
    if (!short.valid) expect(short.reason).toContain("10");
    if (!long.valid) expect(long.reason).toContain("12");
  });

  it("rejects letters and other characters", () => {
    const result = validateAbn("51824753S56");
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/only digits/);
    expect(validateAbn("51.824.753.556").valid).toBe(false);
  });

  it("rejects empty input", () => {
    expect(validateAbn("").valid).toBe(false);
    expect(validateAbn("   ").valid).toBe(false);
  });

  it("rejects an ABN starting with 0", () => {
    expect(validateAbn("01824753556").valid).toBe(false);
  });
});

describe("formatAbn", () => {
  it("groups as 2-3-3-3", () => {
    expect(formatAbn("51824753556")).toBe("51 824 753 556");
  });
});
