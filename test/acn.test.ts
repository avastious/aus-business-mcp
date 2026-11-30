import { describe, expect, it } from "vitest";
import { formatAcn, validateAcn } from "../src/validation/acn.js";

describe("validateAcn", () => {
  it.each([
    "004085616",
    // From ASIC's published list of example ACNs
    "000000019",
    "000250000",
    "005749986",
    "001999999",
    "010499966",
  ])("accepts the known-valid ACN %s", (acn) => {
    const result = validateAcn(acn);
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.acn).toBe(acn);
  });

  it("accepts spaces and dashes", () => {
    expect(validateAcn("004 085 616")).toEqual({
      valid: true,
      acn: "004085616",
      formatted: "004 085 616",
    });
    expect(validateAcn("004-085-616").valid).toBe(true);
  });

  it("rejects a wrong check digit", () => {
    const result = validateAcn("004085617");
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.reason).toMatch(/check digit/i);
  });

  it.each(["123456789", "111111111"])("rejects %s", (acn) => {
    expect(validateAcn(acn).valid).toBe(false);
  });

  it("rejects the wrong length, including an ABN", () => {
    expect(validateAcn("00408561").valid).toBe(false);
    const abn = validateAcn("53004085616");
    expect(abn.valid).toBe(false);
    if (!abn.valid) expect(abn.reason).toContain("11");
  });

  it("rejects non-digits and empty input", () => {
    expect(validateAcn("00408561X").valid).toBe(false);
    expect(validateAcn("").valid).toBe(false);
  });
});

describe("formatAcn", () => {
  it("groups as 3-3-3", () => {
    expect(formatAcn("004085616")).toBe("004 085 616");
  });
});
