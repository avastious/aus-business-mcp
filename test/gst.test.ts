import { describe, expect, it } from "vitest";
import { calculateGst } from "../src/gst/calculate.js";
import {
  divideRoundHalfAwayFromZero,
  formatCents,
  formatCentsDisplay,
  MoneyParseError,
  parseAmountToCents,
} from "../src/gst/money.js";

describe("parseAmountToCents", () => {
  it.each([
    ["100", 10000n],
    ["100.5", 10050n],
    ["100.05", 10005n],
    ["0.1", 10n],
    [".5", 50n],
    ["5.", 500n],
    ["$1,234.56", 123456n],
    ["A$99.95", 9995n],
    ["AUD 20", 2000n],
    ["-20.50", -2050n],
    ["-$20.50", -2050n],
    [" 42 ", 4200n],
    [0.1, 10n],
    [19.99, 1999n],
    [1234, 123400n],
  ] as const)("parses %j", (input, expected) => {
    expect(parseAmountToCents(input)).toBe(expected);
  });

  it.each(["", "abc", "1.2.3", "12,34", "1,2345", "$", "10.005", "--5", "1e3"])(
    "rejects %j",
    (input) => {
      expect(() => parseAmountToCents(input)).toThrow(MoneyParseError);
    },
  );

  it("rejects non-finite and exponent-form numbers", () => {
    expect(() => parseAmountToCents(Number.NaN)).toThrow(MoneyParseError);
    expect(() => parseAmountToCents(Infinity)).toThrow(MoneyParseError);
    expect(() => parseAmountToCents(1e21)).toThrow(MoneyParseError);
  });

  it("does not suffer floating-point error", () => {
    // 0.1 + 0.2 !== 0.3 in floating point, but the parsed cents add up exactly.
    expect(parseAmountToCents("0.1") + parseAmountToCents("0.2")).toBe(parseAmountToCents("0.3"));
  });
});

describe("divideRoundHalfAwayFromZero", () => {
  it("rounds halves away from zero", () => {
    expect(divideRoundHalfAwayFromZero(5n, 10n)).toBe(1n);
    expect(divideRoundHalfAwayFromZero(-5n, 10n)).toBe(-1n);
    expect(divideRoundHalfAwayFromZero(4n, 10n)).toBe(0n);
    expect(divideRoundHalfAwayFromZero(15n, 10n)).toBe(2n);
    expect(divideRoundHalfAwayFromZero(10000n, 11n)).toBe(909n);
  });
});

describe("formatCents", () => {
  it("formats cents with 2 decimal places", () => {
    expect(formatCents(0n)).toBe("0.00");
    expect(formatCents(5n)).toBe("0.05");
    expect(formatCents(123456n)).toBe("1234.56");
    expect(formatCents(-2050n)).toBe("-20.50");
    expect(formatCentsDisplay(123456789n)).toBe("$1,234,567.89");
    expect(formatCentsDisplay(-2050n)).toBe("-$20.50");
  });
});

describe("calculateGst", () => {
  it("adds GST to an exclusive amount", () => {
    expect(calculateGst("100", "add")).toMatchObject({
      exclusive: "100.00",
      gst: "10.00",
      inclusive: "110.00",
      gstCents: 1000,
      ratePercent: 10,
    });
  });

  it("extracts GST from an inclusive amount (amount / 11)", () => {
    expect(calculateGst("110", "extract")).toMatchObject({
      exclusive: "100.00",
      gst: "10.00",
      inclusive: "110.00",
    });
    expect(calculateGst("100", "extract")).toMatchObject({
      exclusive: "90.91",
      gst: "9.09",
      inclusive: "100.00",
    });
  });

  it("rounds to the nearest cent", () => {
    // 0.05 / 10 = 0.005 -> 0.01
    expect(calculateGst("0.05", "add").gst).toBe("0.01");
    // 0.04 / 10 = 0.004 -> 0.00
    expect(calculateGst("0.04", "add").gst).toBe("0.00");
    // 0.06 / 11 = 0.00545 -> 0.01
    expect(calculateGst("0.06", "extract").gst).toBe("0.01");
    // 19.99 / 10 = 1.999 -> 2.00
    expect(calculateGst("19.99", "add")).toMatchObject({ gst: "2.00", inclusive: "21.99" });
    // 1234.56 / 11 = 112.2327... -> 112.23
    expect(calculateGst("1234.56", "extract")).toMatchObject({
      gst: "112.23",
      exclusive: "1122.33",
    });
  });

  it("always keeps exclusive + gst = inclusive exactly", () => {
    for (let cents = 0; cents <= 5000; cents += 7) {
      const amount = formatCents(BigInt(cents));
      for (const mode of ["add", "extract"] as const) {
        const r = calculateGst(amount, mode);
        expect(r.exclusiveCents + r.gstCents).toBe(r.inclusiveCents);
      }
    }
  });

  it("handles zero and credit notes", () => {
    expect(calculateGst("0", "add").inclusive).toBe("0.00");
    expect(calculateGst("-110", "extract")).toMatchObject({ gst: "-10.00", exclusive: "-100.00" });
    expect(calculateGst("-0.05", "add").gst).toBe("-0.01");
  });

  it("handles large amounts exactly", () => {
    expect(calculateGst("123456789012.34", "add")).toMatchObject({
      gst: "12345678901.23",
      inclusive: "135802467913.57",
    });
  });
});
