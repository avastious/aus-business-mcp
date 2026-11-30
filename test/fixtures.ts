/**
 * ABR response fixtures.
 *
 * LIVE_* fixtures are real responses from the ABR JSON service, captured on 2026-11-30 with
 * `npm run capture-fixtures` (GUID removed). Raw files are in test/fixtures/live/.
 *
 * OBSERVED_* fixtures were copied from the live service called without parameters.
 *
 * DERIVED_* fixtures are live responses with one field changed, for cases we have no real sample of.
 */
import { readFileSync } from "node:fs";

function readLive(name: string): string {
  return readFileSync(new URL(`./fixtures/live/${name}.jsonp`, import.meta.url), "utf8");
}

/** Strips the callback(...) wrapper of a fixture we captured ourselves (test-only helper). */
function payloadOf(raw: string): Record<string, any> {
  return JSON.parse(raw.slice(raw.indexOf("(") + 1, raw.lastIndexOf(")")));
}

/** ABN 51 824 753 556, Australian Taxation Office: active, GST-registered, no business names. */
export const LIVE_ABN_ACTIVE_RAW = readLive("abn-active");
export const LIVE_ABN_ACTIVE = payloadOf(LIVE_ABN_ACTIVE_RAW);

/** ABN 44 008 698 628: a cancelled company, Gst null. */
export const LIVE_ABN_CANCELLED_RAW = readLive("abn-cancelled");
export const LIVE_ABN_CANCELLED = payloadOf(LIVE_ABN_CANCELLED_RAW);

/** ABN 10 000 000 000: valid checksum, never issued. Message "No record found". */
export const LIVE_ABN_NOT_FOUND_RAW = readLive("abn-not-found");

/** ACN 004 085 616: active company with ~300 business names (including a duplicate). */
export const LIVE_ACN_RAW = readLive("acn");
export const LIVE_ACN = payloadOf(LIVE_ACN_RAW);

/** MatchingNames for "bunnings", maxResults 5: mixes active (0000000001) and cancelled (0000000002) ABNs. */
export const LIVE_NAMES_RAW = readLive("names");
export const LIVE_NAMES = payloadOf(LIVE_NAMES_RAW);

export const OBSERVED_ABN_INVALID =
  'callback({"Abn":"","AbnStatus":"","AbnStatusEffectiveFrom":"","Acn":"","AddressDate":null,' +
  '"AddressPostcode":"","AddressState":"","BusinessName":[],"EntityName":"","EntityTypeCode":"",' +
  '"EntityTypeName":"","Gst":null,"Message":"Search text is not a valid ABN or ACN"})';

export const OBSERVED_NAMES_EMPTY = 'callback({"Message":"No name search criteria entered","Names":[]})';

/** An active ABN that is not registered for GST: the live ATO record with Gst set to null. */
export const DERIVED_ABN_NO_GST = { ...LIVE_ABN_ACTIVE, Abn: "33051775556", Gst: null };

export function jsonp(payload: unknown, callback = "callback"): string {
  return `${callback}(${JSON.stringify(payload)})`;
}
