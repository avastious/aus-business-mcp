import { normaliseNumber } from "./abn.js";

const ACN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

export type AcnValidation =
  | { valid: true; acn: string; formatted: string }
  | { valid: false; input: string; reason: string };

/** Formats 9 digits as "004 085 616". */
export function formatAcn(digits: string): string {
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)}`;
}

/**
 * Validates an ACN's format and check digit offline.
 * Algorithm (ASIC): weight the first 8 digits by 8..1, sum, and the check digit
 * (9th digit) must equal (10 - (sum mod 10)) mod 10.
 */
export function validateAcn(input: string): AcnValidation {
  const digits = normaliseNumber(input);

  if (digits.length === 0) {
    return { valid: false, input, reason: "No ACN was given." };
  }
  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      input,
      reason: "An ACN may contain only digits, spaces and dashes.",
    };
  }
  if (digits.length !== 9) {
    return {
      valid: false,
      input,
      reason: `An ACN has 9 digits; this has ${digits.length}.`,
    };
  }

  let sum = 0;
  for (let i = 0; i < 8; i++) {
    sum += Number(digits[i]) * ACN_WEIGHTS[i]!;
  }
  const expected = (10 - (sum % 10)) % 10;

  if (Number(digits[8]) !== expected) {
    return {
      valid: false,
      input,
      reason: "The ACN check digit is wrong, so this is not a real ACN (check for a mistyped digit).",
    };
  }

  return { valid: true, acn: digits, formatted: formatAcn(digits) };
}
