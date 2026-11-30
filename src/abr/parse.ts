/**
 * Turns raw ABR JSON into clean records.
 *
 * Confirmed against live responses from https://abr.business.gov.au/json/ (v9.1) on 2026-11-30
 * (the official JSON reference page is offline); see test/fixtures/live/:
 * - AbnDetails/AcnDetails: Abn, AbnStatus ("Active"/"Cancelled"), AbnStatusEffectiveFrom, Acn,
 *   AddressDate, AddressPostcode, AddressState, BusinessName (array of strings, may repeat),
 *   EntityName, EntityTypeCode, EntityTypeName, Gst (date or null), Message.
 *   Dates are "YYYY-MM-DD". Not found: Message "No record found", with the ABN echoed back.
 * - MatchingNames: Message, Names[] of { Abn, AbnStatus, IsCurrent, Name, NameType, Postcode, Score,
 *   State }. Here AbnStatus is a code: "0000000001" = Active, "0000000002" = Cancelled.
 *
 * The parsers still accept other plausible shapes (object business names, other date formats) so a
 * future ABR change degrades gracefully instead of breaking.
 */
import { formatAbn } from "../validation/abn.js";
import { AbrError, errorFromAbrMessage } from "./errors.js";
import type { AbnRecord, NameMatch } from "./types.js";

type Raw = Record<string, unknown>;

function asObject(value: unknown): Raw {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Raw;
  throw new AbrError("bad_response", "The ABR response was not a JSON object.");
}

function str(value: unknown): string | null {
  if (typeof value === "string") {
    const t = value.trim();
    return t ? t : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

// .NET timestamps for register dates are midnight in Canberra, so read them in that time zone.
// The en-CA locale formats dates as YYYY-MM-DD.
const sydneyDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Normalises an ABR date to YYYY-MM-DD where possible. Handles ISO strings ("2000-07-01",
 * "2000-07-01T00:00:00"), .NET JSON dates ("/Date(962409600000)/") and dd/mm/yyyy.
 * Anything else is returned unchanged rather than guessed at.
 */
export function normaliseDate(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;

  const iso = /^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/.exec(text);
  if (iso) return iso[1]!;

  const dotnet = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/.exec(text);
  if (dotnet) return sydneyDate.format(new Date(Number(dotnet[1])));

  const au = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (au) return `${au[3]}-${au[2]!.padStart(2, "0")}-${au[1]!.padStart(2, "0")}`;

  return text;
}

function businessNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      if (item.trim()) names.push(item.trim());
    } else if (item && typeof item === "object") {
      const o = item as Raw;
      const name = str(o.Name) ?? str(o.OrganisationName) ?? str(o.BusinessName);
      if (name) names.push(name);
    }
  }
  return [...new Set(names)];
}

/** Parses an AbnDetails or AcnDetails payload. Throws AbrError for ABR errors and empty results. */
export function parseAbnDetails(payload: unknown): AbnRecord {
  const raw = asObject(payload);

  const error = errorFromAbrMessage(str(raw.Message));
  if (error) throw error;

  const abn = str(raw.Abn);
  if (!abn) {
    throw new AbrError("not_found", "The ABR has no record matching that number.");
  }

  const abnStatus = str(raw.AbnStatus) ?? "Unknown";
  const isActive = abnStatus.toLowerCase() === "active";
  const gstFrom = normaliseDate(raw.Gst);
  // A cancelled ABN cannot be registered for GST, whatever the Gst field says.
  const gstRegistered = isActive && gstFrom !== null;

  return {
    abn,
    abnFormatted: abn.length === 11 ? formatAbn(abn) : abn,
    abnStatus,
    isActive,
    abnStatusEffectiveFrom: normaliseDate(raw.AbnStatusEffectiveFrom),
    acn: str(raw.Acn),
    entityName: str(raw.EntityName) ?? "(no entity name on the register)",
    entityTypeCode: str(raw.EntityTypeCode),
    entityTypeName: str(raw.EntityTypeName),
    gstRegistered,
    gstRegisteredFrom: gstRegistered ? gstFrom : null,
    gstStatus: gstRegistered ? `Registered for GST from ${gstFrom}` : "Not registered for GST",
    state: str(raw.AddressState),
    postcode: str(raw.AddressPostcode),
    addressDate: normaliseDate(raw.AddressDate),
    businessNames: businessNames(raw.BusinessName),
  };
}

function bool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (["true", "y", "yes", "1"].includes(v)) return true;
    if (["false", "n", "no", "0"].includes(v)) return false;
  }
  return null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

/** MatchingNames gives ABN status as a code; verified by looking up ABNs with each code. */
const ABN_STATUS_CODES: Record<string, string> = {
  "0000000001": "Active",
  "0000000002": "Cancelled",
};

export function decodeAbnStatus(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  return ABN_STATUS_CODES[text] ?? text;
}

/** Parses a MatchingNames payload. An empty result is returned as [], not an error. */
export function parseMatchingNames(payload: unknown): NameMatch[] {
  const raw = asObject(payload);

  const error = errorFromAbrMessage(str(raw.Message));
  if (error) {
    if (error.code === "not_found") return [];
    throw error;
  }

  if (raw.Names === undefined || raw.Names === null) return [];
  if (!Array.isArray(raw.Names)) {
    throw new AbrError("bad_response", "The ABR name search response had no list of names.");
  }

  const matches: NameMatch[] = [];
  for (const item of raw.Names) {
    if (!item || typeof item !== "object") continue;
    const o = item as Raw;
    const abn = str(o.Abn);
    const name = str(o.Name);
    if (!abn || !name) continue;
    matches.push({
      abn,
      abnFormatted: abn.length === 11 ? formatAbn(abn) : abn,
      name,
      nameType: str(o.NameType),
      abnStatus: decodeAbnStatus(o.AbnStatus),
      isCurrent: bool(o.IsCurrent),
      state: str(o.State),
      postcode: str(o.Postcode),
      score: num(o.Score),
    });
  }
  return matches;
}
