# Changelog

## 0.1.2 (2026-12-02)

- Add `mcpName` and `server.json` for listing in the official MCP Registry as `io.github.avastious/aus-business-mcp`.

## 0.1.1 (2026-12-02)

- Link the npm package to its GitHub repository, homepage and issue tracker.

## 0.1.0 (2026-12-02)

First release.

- `validate_abn`, `validate_acn`: offline checksum validation.
- `lookup_abn`, `lookup_acn`, `search_business_name`: Australian Business Register JSON web services.
- `check_gst_registration`: yes/no GST answer with effective date.
- `calculate_gst`: exact 10% GST maths in whole cents.
- One-hour in-memory cache, 10 second timeout, typed errors.
