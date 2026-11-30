import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it } from "vitest";
import type { FetchLike } from "../src/abr/client.js";
import { createServer, SERVER_VERSION } from "../src/server.js";
import {
  DERIVED_ABN_NO_GST,
  LIVE_ABN_ACTIVE_RAW,
  LIVE_ABN_CANCELLED_RAW,
  LIVE_ABN_NOT_FOUND_RAW,
  LIVE_ACN,
  LIVE_ACN_RAW,
  LIVE_NAMES_RAW,
  jsonp,
} from "./fixtures.js";
import { mockFetch } from "./helpers.js";

const GUID = "00000000-test-guid-0000-000000000000";
let client: Client | undefined;

async function connect(options: { guid?: string; fetch?: FetchLike; timeoutMs?: number }) {
  const server = createServer(options);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

async function call(c: Client, name: string, args: Record<string, unknown>) {
  const result = (await c.callTool({ name, arguments: args })) as CallToolResult;
  const text = result.content.map((p) => (p.type === "text" ? p.text : "")).join("\n");
  return { result, text, data: result.structuredContent as Record<string, any> | undefined };
}

/** A mock ABR whose AbnDetails replies come from real captured responses, chosen by ABN. */
function liveAbr(): FetchLike {
  const byAbn: Record<string, string> = {
    "51824753556": LIVE_ABN_ACTIVE_RAW,
    "44008698628": LIVE_ABN_CANCELLED_RAW,
    "33051775556": jsonp(DERIVED_ABN_NO_GST),
  };
  return async (url) => {
    const u = new URL(url);
    if (!u.pathname.endsWith("AbnDetails.aspx")) throw new Error(`Unexpected request: ${u.pathname}`);
    const body = byAbn[u.searchParams.get("abn") ?? ""] ?? LIVE_ABN_NOT_FOUND_RAW;
    return { ok: true, status: 200, text: async () => body };
  };
}

afterEach(async () => {
  await client?.close();
  client = undefined;
});

describe("server", () => {
  it("lists all seven tools with descriptions and schemas", async () => {
    const c = await connect({ guid: GUID, fetch: mockFetch([]) });
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "calculate_gst",
      "check_gst_registration",
      "lookup_abn",
      "lookup_acn",
      "search_business_name",
      "validate_abn",
      "validate_acn",
    ]);
    for (const tool of tools) {
      expect(tool.description!.length).toBeGreaterThan(150);
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema).toBeDefined();
    }
  });

  it("keeps the version in step with package.json", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(SERVER_VERSION).toBe(pkg.version);
  });
});

describe("offline tools without a GUID", () => {
  it("validate_abn works", async () => {
    const fetch = mockFetch([]);
    const c = await connect({ guid: undefined, fetch });
    const ok = await call(c, "validate_abn", { abn: "51 824 753 556" });
    expect(ok.data).toEqual({ valid: true, abn: "51824753556", formatted: "51 824 753 556" });
    const bad = await call(c, "validate_abn", { abn: "51 824 753 557" });
    expect(bad.result.isError).toBeFalsy();
    expect(bad.data).toMatchObject({ valid: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("validate_acn works", async () => {
    const c = await connect({ guid: undefined, fetch: mockFetch([]) });
    expect((await call(c, "validate_acn", { acn: "004-085-616" })).data).toMatchObject({ valid: true });
    expect((await call(c, "validate_acn", { acn: "004085617" })).data).toMatchObject({ valid: false });
  });

  it("calculate_gst works", async () => {
    const c = await connect({ guid: undefined, fetch: mockFetch([]) });
    const add = await call(c, "calculate_gst", { amount: "100", mode: "add" });
    expect(add.data).toMatchObject({ exclusive: "100.00", gst: "10.00", inclusive: "110.00" });
    expect(add.text).toBe("$100.00 excluding GST + $10.00 GST = $110.00 including GST.");
    const extract = await call(c, "calculate_gst", { amount: 100, mode: "extract" });
    expect(extract.data).toMatchObject({ gst: "9.09", exclusive: "90.91" });
    const bad = await call(c, "calculate_gst", { amount: "ten dollars", mode: "add" });
    expect(bad.result.isError).toBe(true);
    expect(bad.text).toContain("invalid_input");
  });

  it.each([
    ["lookup_abn", { abn: "51824753556" }],
    ["lookup_acn", { acn: "004085616" }],
    ["search_business_name", { name: "bunnings" }],
    ["check_gst_registration", { abn: "51824753556" }],
  ])("%s explains how to get a GUID", async (name, args) => {
    const fetch = mockFetch([]);
    const c = await connect({ guid: undefined, fetch });
    const { result, text } = await call(c, name, args);
    expect(result.isError).toBe(true);
    expect(text).toContain("missing_guid");
    expect(text).toContain("https://abr.business.gov.au/Documentation/WebServiceRegistration");
    expect(text).toContain("ABR_GUID");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("lookup_abn", () => {
  it("returns the record, text summary and disclaimer", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { result, text, data } = await call(c, "lookup_abn", { abn: "51-824-753-556" });
    expect(result.isError).toBeFalsy();
    expect(data).toMatchObject({
      entityName: "AUSTRALIAN TAXATION OFFICE",
      abnStatus: "Active",
      entityTypeName: "Commonwealth Government Entity",
      gstRegisteredFrom: "2000-07-01",
      state: "NSW",
      postcode: "2640",
      businessNames: [],
    });
    expect(data!.disclaimer).toContain("at the time of lookup");
    expect(text).toContain("AUSTRALIAN TAXATION OFFICE");
    expect(text).toContain("Registered for GST from 2000-07-01");
    expect(text).toContain("Business names: none registered");
    expect(text).toContain("at the time of lookup");
  });

  it("rejects an invalid ABN without calling the ABR", async () => {
    const fetch = mockFetch([]);
    const c = await connect({ guid: GUID, fetch });
    const { result, text } = await call(c, "lookup_abn", { abn: "12345678901" });
    expect(result.isError).toBe(true);
    expect(text).toContain("invalid_input");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports not found", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { result, text } = await call(c, "lookup_abn", { abn: "10000000000" });
    expect(result.isError).toBe(true);
    expect(text).toContain("not_found");
  });

  it("flags a cancelled ABN", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { result, text, data } = await call(c, "lookup_abn", { abn: "44 008 698 628" });
    expect(result.isError).toBeFalsy();
    expect(data).toMatchObject({ isActive: false, abnStatus: "Cancelled", gstRegistered: false });
    expect(text).toContain("WARNING: this ABN is cancelled");
  });

  it("reports a timeout", async () => {
    const fetch = mockFetch([{ endpoint: "AbnDetails.aspx", hang: true }]);
    const c = await connect({ guid: GUID, fetch, timeoutMs: 20 });
    const { result, text } = await call(c, "lookup_abn", { abn: "51824753556" });
    expect(result.isError).toBe(true);
    expect(text).toContain("timeout");
  });
});

describe("lookup_acn", () => {
  it("returns the linked ABN record and keeps a long business-name list out of the text", async () => {
    const fetch = mockFetch([{ endpoint: "AcnDetails.aspx", body: LIVE_ACN_RAW }]);
    const c = await connect({ guid: GUID, fetch });
    const { data, text } = await call(c, "lookup_acn", { acn: "004 085 616" });
    const unique = new Set(LIVE_ACN.BusinessName as string[]).size;
    expect(data).toMatchObject({ abn: "53004085616", acn: "004085616", entityTypeCode: "PRV" });
    expect(data!.businessNames).toHaveLength(unique);
    expect(text).toContain("ACN: 004 085 616");
    expect(text).toContain(`Business names: ${unique} registered, including BP CARLINGFORD`);
    expect(text).toContain(`(all ${unique} are in the businessNames field)`);
    expect(text).not.toContain("BP EXPRESS"); // the last name is only in structuredContent
    expect(text.length).toBeLessThan(2000);
  });

  it("rejects an invalid ACN", async () => {
    const c = await connect({ guid: GUID, fetch: mockFetch([]) });
    expect((await call(c, "lookup_acn", { acn: "004085617" })).text).toContain("invalid_input");
  });
});

describe("search_business_name", () => {
  it("returns matches and flags cancelled ABNs", async () => {
    const fetch = mockFetch([{ endpoint: "MatchingNames.aspx", body: LIVE_NAMES_RAW }]);
    const c = await connect({ guid: GUID, fetch });
    const { data, text } = await call(c, "search_business_name", { name: "bunnings", maxResults: 5 });
    expect(data).toMatchObject({ query: "bunnings", count: 5 });
    expect(data!.matches[0]).toMatchObject({
      abn: "26008672179",
      name: "BUNNINGS",
      abnStatus: "Active",
      state: "VIC",
      score: 99,
    });
    expect(text).toContain("1. BUNNINGS (ABN 26 008 672 179) - Business Name, VIC 3121, score 99");
    expect(text).toContain(
      "3. BUNNINGS (NORTHERN TERRITORY) PTY LTD (ABN 44 008 698 628) - ABN CANCELLED, Entity Name",
    );
    expect(new URL(fetch.mock.calls[0]![0]).searchParams.get("maxResults")).toBe("5");
  });

  it("returns an empty list when nothing matches", async () => {
    const fetch = mockFetch([
      { endpoint: "MatchingNames.aspx", body: jsonp({ Message: "No record found", Names: [] }) },
    ]);
    const c = await connect({ guid: GUID, fetch });
    const { result, data, text } = await call(c, "search_business_name", { name: "zzzzqqq" });
    expect(result.isError).toBeFalsy();
    expect(data).toMatchObject({ count: 0, matches: [] });
    expect(text).toContain("No businesses found");
  });

  it("rejects a too-short name", async () => {
    const c = await connect({ guid: GUID, fetch: mockFetch([]) });
    expect((await call(c, "search_business_name", { name: " a " })).result.isError).toBe(true);
  });
});

describe("check_gst_registration", () => {
  it("answers yes with the effective date", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { data, text } = await call(c, "check_gst_registration", { abn: "51 824 753 556" });
    expect(data).toMatchObject({ registered: true, answer: "yes", gstRegisteredFrom: "2000-07-01" });
    expect(text).toMatch(/^Yes\. AUSTRALIAN TAXATION OFFICE/);
  });

  it("answers no when not registered", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { data } = await call(c, "check_gst_registration", { abn: "33051775556" });
    expect(data).toMatchObject({ registered: false, answer: "no", gstRegisteredFrom: null, isActive: true });
  });

  it("answers no for a cancelled ABN", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { data, text } = await call(c, "check_gst_registration", { abn: "44008698628" });
    expect(data).toMatchObject({ registered: false, answer: "no", isActive: false });
    expect(text).toContain("cancelled");
  });

  it("reports an ABN that does not exist", async () => {
    const c = await connect({ guid: GUID, fetch: liveAbr() });
    const { result, text } = await call(c, "check_gst_registration", { abn: "10000000000" });
    expect(result.isError).toBe(true);
    expect(text).toContain("not_found");
  });

  it("shares the lookup_abn cache", async () => {
    const f = mockFetch([{ endpoint: "AbnDetails.aspx", body: LIVE_ABN_ACTIVE_RAW }]);
    const c = await connect({ guid: GUID, fetch: f });
    await call(c, "lookup_abn", { abn: "51824753556" });
    await call(c, "check_gst_registration", { abn: "51824753556" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
