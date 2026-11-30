# aus-business-mcp

An [MCP](https://modelcontextprotocol.io) server that gives AI agents reliable tools for Australian business data:
validate ABNs and ACNs, look businesses up on the Australian Business Register (ABR), check GST registration
before paying an invoice, and do exact GST maths.

| Tool | What it does | Needs `ABR_GUID` |
| --- | --- | --- |
| `validate_abn` | Checks an ABN's format and checksum offline | No |
| `validate_acn` | Checks an ACN's format and check digit offline | No |
| `calculate_gst` | Adds GST to, or extracts GST from, an amount (10%, to the cent) | No |
| `lookup_abn` | Entity name, ABN status, entity type, GST, state, postcode, business names | Yes |
| `lookup_acn` | The same, found by ACN | Yes |
| `search_business_name` | Top name matches with ABN, state and match score | Yes |
| `check_gst_registration` | Yes/no: is this ABN registered for GST, and since when? | Yes |

Every tool returns a readable text answer for the agent plus typed `structuredContent` (each tool declares an
`outputSchema`). Errors come back as tool errors with a code such as `invalid_input`, `not_found`,
`missing_guid`, `guid_rejected`, `timeout`, `network`, `http`, `bad_response` or `abr_error`.

## Get a free ABR GUID

The lookup tools use the ABR's free [ABN Lookup web services](https://abr.business.gov.au/Documentation/WebServiceRegistration),
which need an authentication GUID:

1. Go to <https://abr.business.gov.au/Documentation/WebServiceRegistration>.
2. Read the conditions, accept the web services agreement and fill in the registration form.
3. The ABR emails you a GUID (it looks like `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).
4. Set it as the `ABR_GUID` environment variable in your MCP client config (examples below).

Keep the GUID private: don't commit it. Without it, `validate_abn`, `validate_acn` and `calculate_gst` still work,
and the lookup tools return a message explaining how to get one.

## Install

Requires Node.js 18.17 or later.

### Claude Desktop

Open **Settings → Developer → Edit Config** and add the server to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "aus-business": {
      "command": "npx",
      "args": ["-y", "aus-business-mcp"],
      "env": {
        "ABR_GUID": "your-guid-here"
      }
    }
  }
}
```

Restart Claude Desktop. If the server doesn't start on Windows, use `"command": "cmd"` with
`"args": ["/c", "npx", "-y", "aus-business-mcp"]`.

### Claude Code

```bash
claude mcp add aus-business --env ABR_GUID=your-guid-here -- npx -y aus-business-mcp
```

Add `--scope user` to make it available in every project. Check it with `claude mcp list`, or `/mcp` inside a session.

### Other MCP clients

Run `npx -y aus-business-mcp` as a stdio server with `ABR_GUID` in its environment.

## Examples

### validate_abn

```json
{ "abn": "51 824 753 556" }
```
```json
{ "valid": true, "abn": "51824753556", "formatted": "51 824 753 556" }
```

A mistyped ABN returns `{ "valid": false, "reason": "The ABN checksum is wrong, ..." }`. Passing the checksum
does not mean the ABN is registered; use `lookup_abn` for that.

### validate_acn

```json
{ "acn": "004-085-616" }
```
```json
{ "valid": true, "acn": "004085616", "formatted": "004 085 616" }
```

### calculate_gst

```json
{ "amount": "100.00", "mode": "add" }
```
```json
{ "mode": "add", "exclusive": "100.00", "gst": "10.00", "inclusive": "110.00",
  "exclusiveCents": 10000, "gstCents": 1000, "inclusiveCents": 11000, "ratePercent": 10 }
```

```json
{ "amount": "100.00", "mode": "extract" }
```
→ `gst: "9.09"`, `exclusive: "90.91"` (GST = inclusive ÷ 11). All maths is in whole cents with `bigint`, and
results are rounded to the nearest cent (half a cent rounds away from zero).

### lookup_abn

```json
{ "abn": "51 824 753 556" }
```
Text result:
```
AUSTRALIAN TAXATION OFFICE
ABN: 51 824 753 556 (Active from 1999-11-01)
Entity type: Commonwealth Government Entity
GST: Registered for GST from 2000-07-01
Location: NSW 2640
Business names: none registered

Results reflect the Australian Business Register at the time of lookup. ...
```
`structuredContent` holds `abn`, `abnStatus`, `isActive`, `abnStatusEffectiveFrom`, `acn`, `entityName`,
`entityTypeCode`, `entityTypeName`, `gstRegistered`, `gstRegisteredFrom`, `gstStatus`, `state`, `postcode`,
`addressDate`, `businessNames`, `disclaimer` and `retrievedAt`.

### lookup_acn

```json
{ "acn": "004 085 616" }
```
Returns the ABN record linked to that company, with the same fields as `lookup_abn`.

### search_business_name

```json
{ "name": "bunnings", "maxResults": 3 }
```
```
Top 3 matches for "bunnings":
1. BUNNINGS (ABN 26 008 672 179) - Business Name, VIC 3121, score 99
2. BUNNING'S HANDICRAFTS (ABN 63 099 797 977) - ABN CANCELLED, Trading Name, VIC 3105, score 98
3. BUNNINGS (NORTHERN TERRITORY) PTY LTD (ABN 44 008 698 628) - ABN CANCELLED, Entity Name, WA 6106, score 98
```

### check_gst_registration

```json
{ "abn": "51 824 753 556" }
```
```json
{ "registered": true, "answer": "yes", "gstRegisteredFrom": "2000-07-01",
  "entityName": "AUSTRALIAN TAXATION OFFICE", "abnStatus": "Active", "isActive": true,
  "reason": "Yes. AUSTRALIAN TAXATION OFFICE (ABN 51 824 753 556) has been registered for GST since 2000-07-01.", ... }
```
A cancelled ABN always answers `"no"`.

## Behaviour

- **Offline first:** ABNs and ACNs are checksum-validated before any network call.
- **Cache:** successful lookups are cached in memory for 1 hour (up to 1,000 entries). Errors are never cached.
  `retrievedAt` tells you when the data was actually fetched.
- **Timeout:** ABR requests time out after 10 seconds.
- **JSONP:** the ABR's JSON service wraps responses in `callback(...)`. The wrapper is stripped with a strict
  pattern and the payload is parsed with `JSON.parse`; the response is never evaluated.
- **Secrets:** the GUID is read only from `ABR_GUID` and is never included in error messages.

## Disclaimer

Results reflect the Australian Business Register at the time of lookup. ABN Lookup is a partial copy of the ABR
and may not be as current as the official register; the Registrar does not guarantee that it is accurate, up to
date or complete. See the [ABR disclaimer](https://abr.business.gov.au/Home/Disclaimer). This project is not
affiliated with or endorsed by the ABR or the ATO, and it is not tax advice.

## Development

```bash
npm install
npm test          # vitest; all network calls are mocked
npm run typecheck
npm run build
```

Try it with the [MCP Inspector](https://github.com/modelcontextprotocol/inspector):

```bash
npm run build
npx @modelcontextprotocol/inspector -e ABR_GUID=your-guid-here node dist/index.js
```

### Live ABR checks

The ABR's JSON reference page is currently offline, so the parsers were verified against real responses
(captured 2026-11-30, `https://abr.business.gov.au/json/` v9.1) instead. Those responses, with the GUID
removed, are the test fixtures in `test/fixtures/live/`. Notable details:

- Dates are `YYYY-MM-DD`; `Gst` is `null` when not registered (including on cancelled ABNs).
- `BusinessName` is an array of strings and may contain duplicates (removed by the parser). Large companies can
  have hundreds, so the text answer lists the first 15 and `businessNames` holds them all.
- An ABN that was never issued returns `Message: "No record found"`.
- In `MatchingNames`, `AbnStatus` is a code: `0000000001` = Active, `0000000002` = Cancelled. Name searches
  often return cancelled ABNs, which the tool flags.

To re-check against the live ABR (for example, if a lookup starts failing), put your GUID in `.env`
(copy `.env.example`) and run:

```bash
npm run capture-fixtures   # 5 real requests; saves replies to test/fixtures/live/ with the GUID redacted
npm test
npm run smoke:live         # calls every tool on the built server against the live ABR
```

## Roadmap

- **Super Fund Lookup:** validate a superannuation fund's ABN and USI for payroll and onboarding.
- **BSB validation:** check BSB numbers and return the bank and branch.
- **PayTo:** help agents prepare and check PayTo payment agreements.
- **ATO lodgement via SBR:** Standard Business Reporting integration for lodging forms such as BAS.

## Licence

[MIT](LICENSE)
