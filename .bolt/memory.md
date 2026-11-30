# Project memory

## Product intent & audience

- DOCCheck: document/ID verification tool that validates uploaded documents against rule-based logic.
- Audience likely needs privacy-conscious, offline-capable verification without external government lookups.

## Brand personality & voice

- Privacy-focused and self-contained; emphasizes local processing and no third-party/government data sharing.

## Visual design & UX direction

- Uses Google Fonts for typography (not a government service; acceptable).
- Frontend built with Vite + React.

## Decisions, constraints & rationale

- **No government websites or APIs**: verification must rely solely on uploaded documents and conditions coded in app logic. Confirmed clean — no government endpoints found in frontend, OCR/barcode code, or backend.
- OCR and PDF417 barcode decoding run **locally in the browser**.
- Only external network call is to the project's own Supabase `validate-id` function.
- Google Fonts and Bolt preview references are permitted (not government services).
- No code removal was necessary in this pass; architecture already complies with the no-government-access constraint.

## Open questions & assumptions

- Exact validation rules/conditions used by the `validate-id` Supabase function are not yet documented.
- Supported document/ID types and formats beyond PDF417 barcodes are unspecified.
- Whether Supabase function may later need additional local-only validation logic expansion.