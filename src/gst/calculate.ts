import { divideRoundHalfAwayFromZero, formatCents, parseAmountToCents } from "./money.js";

/** The Australian GST rate is 10%. */
export const GST_RATE_PERCENT = 10;

export type GstMode = "add" | "extract";

export interface GstResult {
  mode: GstMode;
  /** Amounts as decimal strings with 2 places, e.g. "110.00". */
  exclusive: string;
  gst: string;
  inclusive: string;
  /** The same amounts in whole cents. */
  exclusiveCents: number;
  gstCents: number;
  inclusiveCents: number;
  ratePercent: number;
}

/**
 * add: the amount is GST-exclusive; GST = amount / 10 rounded to the nearest cent.
 * extract: the amount is GST-inclusive; GST = amount / 11 rounded to the nearest cent.
 * Halves round away from zero. Negative amounts (credit notes) are supported.
 */
export function calculateGst(amount: string | number, mode: GstMode): GstResult {
  const cents = parseAmountToCents(amount);

  let exclusive: bigint;
  let gst: bigint;
  let inclusive: bigint;

  if (mode === "add") {
    exclusive = cents;
    gst = divideRoundHalfAwayFromZero(cents, 10n);
    inclusive = exclusive + gst;
  } else {
    inclusive = cents;
    gst = divideRoundHalfAwayFromZero(cents, 11n);
    exclusive = inclusive - gst;
  }

  return {
    mode,
    exclusive: formatCents(exclusive),
    gst: formatCents(gst),
    inclusive: formatCents(inclusive),
    exclusiveCents: toSafeNumber(exclusive),
    gstCents: toSafeNumber(gst),
    inclusiveCents: toSafeNumber(inclusive),
    ratePercent: GST_RATE_PERCENT,
  };
}

function toSafeNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError("The amount is too large to calculate safely.");
  }
  return Number(value);
}
