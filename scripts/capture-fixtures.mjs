// Captures real ABR JSON responses for use as test fixtures, with the GUID removed.
// Usage: node --env-file=.env scripts/capture-fixtures.mjs
// Makes 5 requests to abr.business.gov.au. Writes test/fixtures/live/*.jsonp.
import { mkdirSync, writeFileSync } from "node:fs";

const guid = process.env.ABR_GUID?.trim();
if (!guid) {
  console.error("ABR_GUID is not set. Put it in .env and run: node --env-file=.env scripts/capture-fixtures.mjs");
  process.exit(1);
}

const base = "https://abr.business.gov.au/json/";
const requests = [
  // Australian Taxation Office's own ABN (active, public record).
  ["abn-active", "AbnDetails.aspx", { abn: "51824753556" }],
  // A cancelled company ABN (company, not a sole trader, so no individual's name is stored).
  ["abn-cancelled", "AbnDetails.aspx", { abn: "44008698628" }],
  // A checksum-valid ACN (it also forms the ABN 53 004 085 616).
  ["acn", "AcnDetails.aspx", { acn: "004085616" }],
  // Valid checksum, almost certainly unissued: shows the real not-found shape.
  ["abn-not-found", "AbnDetails.aspx", { abn: "10000000000" }],
  ["names", "MatchingNames.aspx", { name: "bunnings", maxResults: "5" }],
];

mkdirSync("test/fixtures/live", { recursive: true });

for (const [label, endpoint, params] of requests) {
  const url = `${base}${endpoint}?${new URLSearchParams({ ...params, callback: "callback", guid })}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  let body = await response.text();
  // Never store the GUID, even if the ABR echoes it.
  body = body.split(guid).join("REDACTED-GUID");
  writeFileSync(`test/fixtures/live/${label}.jsonp`, body);
  console.log(`${label}: HTTP ${response.status}, ${body.length} bytes`);
}
