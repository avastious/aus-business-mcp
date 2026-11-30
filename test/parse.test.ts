import { describe, expect, it } from "vitest";
import { errorFromAbrMessage } from "../src/abr/errors.js";
import { parseJsonp } from "../src/abr/jsonp.js";
import {
  decodeAbnStatus,
  normaliseDate,
  parseAbnDetails,
  parseMatchingNames,
} from "../src/abr/parse.js";
import {
  DERIVED_ABN_NO_GST,
  LIVE_ABN_ACTIVE,
  LIVE_ABN_ACTIVE_RAW,
  LIVE_ABN_CANCELLED_RAW,
  LIVE_ABN_NOT_FOUND_RAW,
  LIVE_ACN_RAW,
  LIVE_NAMES_RAW,
  OBSERVED_ABN_INVALID,
  OBSERVED_NAMES_EMPTY,
} from "./fixtures.js";

describe("parseAbnDetails (live ABR responses)", () => {
  it("maps an active, GST-registered record", () => {
    expect(parseAbnDetails(parseJsonp(LIVE_ABN_ACTIVE_RAW, "callback"))).toEqual({
      abn: "51824753556",
      abnFormatted: "51 824 753 556",
      abnStatus: "Active",
      isActive: true,
      abnStatusEffectiveFrom: "1999-11-01",
      acn: null,
      entityName: "AUSTRALIAN TAXATION OFFICE",
      entityTypeCode: "CGE",
      entityTypeName: "Commonwealth Government Entity",
      gstRegistered: true,
      gstRegisteredFrom: "2000-07-01",
      gstStatus: "Registered for GST from 2000-07-01",
      state: "NSW",
      postcode: "2640",
      addressDate: "2021-04-27",
      businessNames: [],
    });
  });

  it("maps a cancelled record as not registered for GST", () => {
    const r = parseAbnDetails(parseJsonp(LIVE_ABN_CANCELLED_RAW));
    expect(r).toMatchObject({
      abn: "44008698628",
      abnStatus: "Cancelled",
      isActive: false,
      abnStatusEffectiveFrom: "2010-11-17",
      acn: "008698628",
      gstRegistered: false,
      gstRegisteredFrom: null,
      gstStatus: "Not registered for GST",
    });
  });

  it("maps a company found by ACN, with hundreds of business names, de-duplicated", () => {
    const raw = parseJsonp(LIVE_ACN_RAW) as { BusinessName: string[] };
    const r = parseAbnDetails(raw);
    expect(r).toMatchObject({ abn: "53004085616", acn: "004085616", entityTypeCode: "PRV", state: "VIC" });
    expect(raw.BusinessName.length).toBeGreaterThan(100);
    expect(r.businessNames).toEqual([...new Set(raw.BusinessName)]);
    expect(r.businessNames.filter((n) => n === "AIR BP")).toHaveLength(1);
  });

  it("throws not_found for the real 'No record found' response", () => {
    expect(() => parseAbnDetails(parseJsonp(LIVE_ABN_NOT_FOUND_RAW))).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
  });

  it("throws invalid_input for the real invalid-search response", () => {
    expect(() => parseAbnDetails(parseJsonp(OBSERVED_ABN_INVALID))).toThrow(
      expect.objectContaining({ code: "invalid_input" }),
    );
  });

  it("reports no GST registration when Gst is null on an active ABN", () => {
    const r = parseAbnDetails(DERIVED_ABN_NO_GST);
    expect(r).toMatchObject({ isActive: true, gstRegistered: false, gstStatus: "Not registered for GST" });
  });

  it("still accepts BusinessName items as objects", () => {
    const r = parseAbnDetails({
      ...LIVE_ABN_ACTIVE,
      BusinessName: [{ Name: "A" }, { OrganisationName: "B" }, "A", 7, null],
    });
    expect(r.businessNames).toEqual(["A", "B"]);
  });

  it("throws not_found when the ABR returns an empty record with no message", () => {
    expect(() => parseAbnDetails({ ...LIVE_ABN_ACTIVE, Abn: "", Message: "" })).toThrow(
      expect.objectContaining({ code: "not_found" }),
    );
  });

  it("throws bad_response for non-objects", () => {
    expect(() => parseAbnDetails([])).toThrow(expect.objectContaining({ code: "bad_response" }));
    expect(() => parseAbnDetails("x")).toThrow(expect.objectContaining({ code: "bad_response" }));
  });
});

describe("parseMatchingNames (live ABR responses)", () => {
  it("maps matches and decodes ABN status codes", () => {
    const matches = parseMatchingNames(parseJsonp(LIVE_NAMES_RAW));
    expect(matches).toHaveLength(5);
    expect(matches[0]).toEqual({
      abn: "26008672179",
      abnFormatted: "26 008 672 179",
      name: "BUNNINGS",
      nameType: "Business Name",
      abnStatus: "Active",
      isCurrent: true,
      state: "VIC",
      postcode: "3121",
      score: 99,
    });
    expect(matches.map((m) => m.abnStatus)).toEqual([
      "Active",
      "Cancelled",
      "Cancelled",
      "Cancelled",
      "Active",
    ]);
  });

  it("skips items without an ABN or name and coerces string values", () => {
    const matches = parseMatchingNames({
      Message: "",
      Names: [{ Name: "NO ABN" }, null, { Abn: "51824753556", Name: "X", Score: "88", IsCurrent: "Y" }],
    });
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({ score: 88, isCurrent: true });
  });

  it("returns [] for no records", () => {
    expect(parseMatchingNames({ Message: "No record found", Names: [] })).toEqual([]);
    expect(parseMatchingNames({ Message: "No records found", Names: [] })).toEqual([]);
    expect(parseMatchingNames({ Message: "" })).toEqual([]);
  });

  it("throws on the ABR's real empty-search message", () => {
    expect(() => parseMatchingNames(parseJsonp(OBSERVED_NAMES_EMPTY))).toThrow(
      expect.objectContaining({ code: "abr_error" }),
    );
  });
});

describe("decodeAbnStatus", () => {
  it.each([
    ["0000000001", "Active"],
    ["0000000002", "Cancelled"],
    ["Active", "Active"],
    ["0000000009", "0000000009"],
    ["", null],
  ])("decodes %j", (input, expected) => {
    expect(decodeAbnStatus(input)).toBe(expected);
  });
});

describe("normaliseDate", () => {
  it.each([
    ["2000-07-01", "2000-07-01"],
    ["2000-07-01T00:00:00", "2000-07-01"],
    ["/Date(962373600000)/", "2000-07-01"], // midnight 1 July 2000 in Canberra
    ["/Date(962373600000+1000)/", "2000-07-01"],
    ["1/7/2000", "2000-07-01"],
    ["", null],
    [null, null],
    ["sometime", "sometime"],
  ])("normalises %j", (input, expected) => {
    expect(normaliseDate(input)).toBe(expected);
  });
});

describe("errorFromAbrMessage", () => {
  it.each([
    ["", undefined],
    ["The GUID entered is not recognised as a Registered Party", "guid_rejected"],
    [
      "The registration for the party identified by this GUID has been cancelled. Please contact ABNLookup.Support@industry.gov.au for assistance",
      "guid_rejected",
    ],
    ["No record found", "not_found"],
    ["No records found", "not_found"],
    ["Search text is not a valid ABN or ACN", "invalid_input"],
    ["An ABN is invalid in a name search.", "invalid_input"],
    ["System problems have prevented this request from completing", "abr_error"],
    ["Something new", "abr_error"],
  ])("classifies %j", (message, code) => {
    expect(errorFromAbrMessage(message)?.code).toBe(code);
  });
});
