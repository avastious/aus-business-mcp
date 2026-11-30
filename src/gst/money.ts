/**
 * Money helpers that work in whole cents using bigint, so no floating-point maths ever
 * touches an amount. Amounts are parsed from their decimal text, never from a float's binary value.
 */

export class MoneyParseError extends Error {}

const AMOUNT_PATTERN = /^([+-])?(\d+)?(?:\.(\d*))?$/;

/**
 * Parses "1234.5", "$1,234.50", "-20", 99.95 into cents.
 * Accepts an optional leading $ or "A$"/"AUD", comma thousands separators and at most 2 decimal places.
 */
export function parseAmountToCents(input: string | number): bigint {
  let text: string;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) throw new MoneyParseError("The amount must be a finite number.");
    // Shortest round-trip decimal text of the number, e.g. 0.1 -> "0.1". Reject exponent forms.
    text = String(input);
    if (/e/i.test(text)) {
      throw new MoneyParseError("The amount is too large or too small; pass it as a decimal string.");
    }
  } else {
    text = input;
  }

  let cleaned = text.trim().replace(/\s+/g, "");
  let sign = "";
  if (cleaned.startsWith("-") || cleaned.startsWith("+")) {
    sign = cleaned[0]!;
    cleaned = cleaned.slice(1);
  }
  cleaned = cleaned.replace(/^(AUD|A\$|\$)/i, "");
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(cleaned)) cleaned = cleaned.replace(/,/g, "");
  cleaned = sign + cleaned;

  const match = AMOUNT_PATTERN.exec(cleaned);
  if (!match || (match[2] === undefined && !match[3])) {
    throw new MoneyParseError(
      `"${text}" is not a valid amount. Use a plain number such as 1234.50 (no more than 2 decimal places).`,
    );
  }

  const [, signPart, wholePart = "0", fractionPart = ""] = match;
  if (fractionPart.length > 2) {
    throw new MoneyParseError(
      `"${text}" has more than 2 decimal places. Give the amount in dollars and cents, e.g. 1234.50.`,
    );
  }

  const cents = BigInt(wholePart) * 100n + BigInt(fractionPart.padEnd(2, "0"));
  return signPart === "-" ? -cents : cents;
}

/** Divides and rounds to the nearest integer, with halves rounded away from zero (0.5c -> 1c). */
export function divideRoundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new RangeError("denominator must be positive");
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  const rounded = (abs * 2n + denominator) / (denominator * 2n);
  return negative ? -rounded : rounded;
}

/** Formats cents as "1234.50" (no currency symbol, no thousands separators). */
export function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const dollars = abs / 100n;
  const remainder = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${dollars}.${remainder}`;
}

/** Formats cents as "$1,234.50" for human-readable text. */
export function formatCentsDisplay(cents: bigint): string {
  const plain = formatCents(cents);
  const negative = plain.startsWith("-");
  const [whole, fraction] = (negative ? plain.slice(1) : plain).split(".");
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}$${grouped}.${fraction}`;
}
