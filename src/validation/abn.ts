const ABN_WEIGHTS = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19] as const;

export type AbnValidation =
  | { valid: true; abn: string; formatted: string }
  | { valid: false; input: string; reason: string };

/** Removes spaces and dashes (including en/em dashes) that people use when writing ABNs. */
export function normaliseNumber(input: string): string {
  return input.replace(/[\s\-‐-―]/g, "");
}

/** Formats 11 digits as "51 824 753 556". */
export function formatAbn(digits: string): string {
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 11)}`;
}

/**
 * Validates an ABN's format and checksum offline.
 * Algorithm (ABR): subtract 1 from the first digit, multiply each digit by its weight,
 * sum the products; the ABN is valid if the sum is divisible by 89.
 */
export function validateAbn(input: string): AbnValidation {
  const digits = normaliseNumber(input);

  if (digits.length === 0) {
    return { valid: false, input, reason: "No ABN was given." };
  }
  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      input,
      reason: "An ABN may contain only digits, spaces and dashes.",
    };
  }
  if (digits.length !== 11) {
    return {
      valid: false,
      input,
      reason: `An ABN has 11 digits; this has ${digits.length}.`,
    };
  }
  if (digits[0] === "0") {
    return { valid: false, input, reason: "An ABN cannot start with 0." };
  }

  let sum = 0;
  for (let i = 0; i < 11; i++) {
    let d = Number(digits[i]);
    if (i === 0) d -= 1;
    sum += d * ABN_WEIGHTS[i]!;
  }

  if (sum % 89 !== 0) {
    return {
      valid: false,
      input,
      reason: "The ABN checksum is wrong, so this is not a real ABN (check for a mistyped digit).",
    };
  }

  return { valid: true, abn: digits, formatted: formatAbn(digits) };
}
