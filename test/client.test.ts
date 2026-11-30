import { describe, expect, it } from "vitest";
import { AbrClient } from "../src/abr/client.js";
import {
  LIVE_ABN_ACTIVE,
  LIVE_ABN_ACTIVE_RAW,
  LIVE_ABN_NOT_FOUND_RAW,
  LIVE_ACN_RAW,
  LIVE_NAMES_RAW,
  OBSERVED_ABN_INVALID,
  jsonp,
} from "./fixtures.js";
import { mockFetch } from "./helpers.js";

const GUID = "00000000-test-guid-0000-000000000000";

describe("AbrClient", () => {
  it("calls AbnDetails with the right parameters and parses the result", async () => {
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", body: LIVE_ABN_ACTIVE_RAW }]);
    const client = new AbrClient({ guid: GUID, fetch });

    const result = await client.lookupAbn("51824753556");

    expect(result.data.entityName).toBe("AUSTRALIAN TAXATION OFFICE");
    expect(result.fromCache).toBe(false);
    const url = new URL(fetch.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe("https://abr.business.gov.au/json/AbnDetails.aspx");
    expect(url.searchParams.get("abn")).toBe("51824753556");
    expect(url.searchParams.get("guid")).toBe(GUID);
    expect(url.searchParams.get("callback")).toBe("callback");
  });

  it("calls AcnDetails and MatchingNames with the right parameters", async () => {
    const fetch = mockFetch([
      { endpoint: "AcnDetails.aspx", body: LIVE_ACN_RAW },
      { endpoint: "MatchingNames.aspx", body: LIVE_NAMES_RAW },
    ]);
    const client = new AbrClient({ guid: GUID, fetch });

    expect((await client.lookupAcn("004085616")).data.acn).toBe("004085616");
    expect((await client.searchNames("  bunnings   ", 500)).data).toHaveLength(5);

    const acnUrl = new URL(fetch.mock.calls[0]![0]);
    expect(acnUrl.searchParams.get("acn")).toBe("004085616");
    const nameUrl = new URL(fetch.mock.calls[1]![0]);
    expect(nameUrl.searchParams.get("name")).toBe("bunnings");
    expect(nameUrl.searchParams.get("maxResults")).toBe("50"); // capped
  });

  it("throws missing_guid without making a request", async () => {
    const fetch = mockFetch([]);
    const client = new AbrClient({ guid: undefined, fetch });
    await expect(client.lookupAbn("51824753556")).rejects.toMatchObject({
      code: "missing_guid",
      message: expect.stringContaining("abr.business.gov.au"),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("caches successful lookups for an hour", async () => {
    let now = 0;
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", body: LIVE_ABN_ACTIVE_RAW }]);
    const client = new AbrClient({ guid: GUID, fetch, now: () => now });

    await client.lookupAbn("51824753556");
    now = 59 * 60 * 1000;
    const second = await client.lookupAbn("51824753556");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(second.fromCache).toBe(true);
    expect(second.retrievedAt).toBe(new Date(0).toISOString());

    now = 61 * 60 * 1000;
    await client.lookupAbn("51824753556");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not cache errors", async () => {
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", status: 503 }]);
    const client = new AbrClient({ guid: GUID, fetch });
    await expect(client.lookupAbn("51824753556")).rejects.toMatchObject({ code: "http" });
    await expect(client.lookupAbn("51824753556")).rejects.toMatchObject({ code: "http" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("times out", async () => {
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", hang: true }]);
    const client = new AbrClient({ guid: GUID, fetch, timeoutMs: 20 });
    await expect(client.lookupAbn("51824753556")).rejects.toMatchObject({
      code: "timeout",
      message: expect.stringContaining("did not respond"),
    });
  });

  it("uses a 10 second timeout by default", async () => {
    const { REQUEST_TIMEOUT_MS } = await import("../src/config.js");
    expect(REQUEST_TIMEOUT_MS).toBe(10_000);
  });

  it("reports network failures without leaking the GUID", async () => {
    const fetch = mockFetch([
      {
        endpoint: "AbnDetails.aspx",
        error: new TypeError(`fetch failed for https://abr.business.gov.au/json/AbnDetails.aspx?guid=${GUID}`),
      },
    ]);
    const client = new AbrClient({ guid: GUID, fetch });
    const error = await client.lookupAbn("51824753556").catch((e: Error) => e);
    expect(error).toMatchObject({ code: "network" });
    expect((error as Error).message).not.toContain(GUID);
  });

  it("surfaces the ABR's own error messages", async () => {
    const fetch = mockFetch([
      { endpoint: "AbnDetails.aspx", body: jsonp({ ...LIVE_ABN_ACTIVE, Abn: "", Message: "The GUID entered is not recognised as a Registered Party" }) },
      { endpoint: "AcnDetails.aspx", body: OBSERVED_ABN_INVALID },
    ]);
    const client = new AbrClient({ guid: GUID, fetch });
    await expect(client.lookupAbn("51824753556")).rejects.toMatchObject({ code: "guid_rejected" });
    await expect(client.lookupAcn("004085616")).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("rejects responses that are not JSONP", async () => {
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", body: "<html>Maintenance</html>" }]);
    const client = new AbrClient({ guid: GUID, fetch });
    await expect(client.lookupAbn("51824753556")).rejects.toMatchObject({ code: "bad_response" });
  });

  it("reports the real 'No record found' response as not_found, and does not cache it", async () => {
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", body: LIVE_ABN_NOT_FOUND_RAW }]);
    const client = new AbrClient({ guid: GUID, fetch });
    await expect(client.lookupAbn("10000000000")).rejects.toMatchObject({ code: "not_found" });
    await expect(client.lookupAbn("10000000000")).rejects.toMatchObject({ code: "not_found" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
