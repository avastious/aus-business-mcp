# Changelog

## 0.1.0 (unreleased)

First release.

- `validate_abn`, `validate_acn`: offline checksum validation.
- `lookup_abn`, `lookup_acn`, `search_business_name`: Australian Business Register JSON web services.
- `check_gst_registration`: yes/no GST answer with effective date.
- `calculate_gst`: exact 10% GST maths in whole cents.
- One-hour in-memory cache, 10 second timeout, typed errors.
