// Parser for the raw text of an AAMVA-compliant PDF417 barcode (DL/ID card back).
// Accepts the decoded payload as a string; parses the header, elements, and
// provides cross-field comparisons. No external service is contacted.

export interface BarcodeParse {
  ok: boolean;
  reason?: string;
  iin?: string;
  aamvaVersion?: string;
  jurisdictionVersion?: string;
  fields?: Record<string, string>;
}

const FIELD_KEYS = new Set([
  "DAQ", "DCS", "DACS", "DAC", "DAD", "DBB", "DBA", "DBD", "DBC", "DAJ", "DAA", "DBK", "DDE", "DDF", "DDG",
]);

export function parseAamvaBarcode(raw: string): BarcodeParse {
  const text = raw.trim();
  if (!text.startsWith("@")) {
    return { ok: false, reason: "Barcode does not start with the AAMVA header marker." };
  }
  const ansiIndex = text.indexOf("ANSI ");
  if (ansiIndex === -1) {
    return { ok: false, reason: "Barcode header is missing the ANSI marker." };
  }
  const headerMatch = /ANSI (\d{6})(\d{2})(\d{2})?/.exec(text.slice(ansiIndex));
  if (!headerMatch) {
    return { ok: false, reason: "Barcode header is malformed." };
  }
  const iin = headerMatch[1];
  const aamvaVersion = headerMatch[2];
  const jurisdictionVersion = headerMatch[3] ?? "";

  const fields: Record<string, string> = {};
  const body = text.slice(ansiIndex + 5 + headerMatch[0].length - (jurisdictionVersion ? 0 : 0));
  // Subfile elements: three-letter key + value, separated by newlines or "LF" markers.
  const elementRegex = /\n?(D[A-Z]{2})\s*([^@\n]*)/g;
  let element: RegExpExecArray | null;
  while ((element = elementRegex.exec(body)) !== null) {
    const key = element[1];
    if (!FIELD_KEYS.has(key)) continue;
    const value = element[2].trim();
    if (value && !fields[key]) fields[key] = value;
  }

  // Older AAMVA versions use DAA (full name) and DBK (SOC/truncatable name);
  // newer use DCS/DAC/DAD. If neither set is present, parsing failed.
  const hasModernName = fields.DCS !== undefined || fields.DACS !== undefined;
  const hasLegacyName = fields.DAA !== undefined || fields.DBK !== undefined;
  if (!hasModernName && !hasLegacyName) {
    return { ok: false, reason: "Barcode is missing both modern and legacy name elements.", iin, aamvaVersion, jurisdictionVersion };
  }

  return { ok: true, iin, aamvaVersion, jurisdictionVersion, fields };
}

export interface BarcodeComparison {
  id: string;
  status: "pass" | "fail" | "skipped" | "review" | "info";
  detail: string;
}

function normalizeName(value: string): string {
  return value.toUpperCase().replace(/[^A-Z]/g, "");
}

function normalizeNumber(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, "");
}

function aamvaDateOrder(aamvaVersion: string): "MMDDYYYY" | "YYYYMMDD" {
  return aamvaVersion === "01" ? "YYYYMMDD" : "MMDDYYYY";
}

function parseAamvaDate(value: string, order: "MMDDYYYY" | "YYYYMMDD"): string | null {
  if (order === "MMDDYYYY") {
    const match = /^(\d{2})(\d{2})(\d{4})$/.exec(value);
    if (!match) return null;
    return `${match[3]}-${match[1]}-${match[2]}`;
  }
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export interface BarcodeCrossInput {
  licenseNumber: string;
  lastName: string;
  firstName: string;
  sex: string;
  dateOfBirth: string;
  expirationDate: string;
  issueDate: string;
  issuingState: string;
  expectedIin: string;
}

export function compareBarcodeToForm(parse: BarcodeParse, input: BarcodeCrossInput): BarcodeComparison[] {
  if (!parse.ok || !parse.fields) {
    return [{ id: "barcode_read", status: "review", detail: `Barcode could not be read (${parse.reason ?? "unreadable"}). Rescan needed.` }];
  }

  const out: BarcodeComparison[] = [];
  const version = parse.aamvaVersion ?? "00";
  const order = aamvaDateOrder(version);

  const iinMatches = parse.iin === input.expectedIin;
  out.push({
    id: "barcode_iin",
    status: iinMatches ? "pass" : "review",
    detail: iinMatches
      ? `The barcode issuer ID number matches the configured ${input.issuingState} IIN.`
      : `The barcode issuer ID number (${parse.iin}) does not match the configured ${input.issuingState} IIN (${input.expectedIin}).`,
  });

  const barcodeNumber = parse.fields.DAQ ? normalizeNumber(parse.fields.DAQ) : null;
  const formNumber = normalizeNumber(input.licenseNumber);
  const numberMatches = barcodeNumber !== null && barcodeNumber === formNumber;
  out.push({
    id: "barcode_number",
    status: barcodeNumber === null ? "info" : numberMatches ? "pass" : "review",
    detail: barcodeNumber === null
      ? "The barcode does not contain a licence number element (informational)."
      : numberMatches
        ? "The barcode licence number matches the front of the card."
        : "The barcode licence number does not match the front of the card.",
  });

  const barcodeLast = parse.fields.DCS ?? parse.fields.DACS ?? (parse.fields.DAA ? parse.fields.DAA.split(",")[0] : null) ?? (parse.fields.DBK ? parse.fields.DBK.split(",")[0] : null);
  const lastNameMatches = barcodeLast !== null && normalizeName(barcodeLast) === normalizeName(input.lastName);
  out.push({
    id: "barcode_last_name",
    status: barcodeLast === null ? "info" : lastNameMatches ? "pass" : "review",
    detail: barcodeLast === null
      ? "The barcode does not contain a last-name element (informational)."
      : lastNameMatches
        ? "The barcode last name matches the front of the card."
        : "The barcode last name does not match the front of the card.",
  });

  const barcodeFirst = parse.fields.DAC ?? (parse.fields.DAA ? parse.fields.DAA.split(",")[1]?.trim().split(" ")[0] : null);
  const firstNameMatches = barcodeFirst !== null && normalizeName(barcodeFirst) === normalizeName(input.firstName);
  out.push({
    id: "barcode_first_name",
    status: barcodeFirst === null ? "info" : firstNameMatches ? "pass" : "info",
    detail: barcodeFirst === null
      ? "The barcode does not contain a first-name element (informational)."
      : firstNameMatches
        ? "The barcode first name matches the front of the card."
        : "The barcode first name differs from the front of the card (informational; nicknames and truncation are common).",
  });

  const barcodeDob = parse.fields.DBB ? parseAamvaDate(parse.fields.DBB, order) : null;
  const dobMatches = barcodeDob !== null && barcodeDob === input.dateOfBirth;
  out.push({
    id: "barcode_dob",
    status: barcodeDob === null ? "info" : dobMatches ? "pass" : "review",
    detail: barcodeDob === null
      ? "The barcode does not contain a date-of-birth element (informational)."
      : dobMatches
        ? "The barcode date of birth matches the front of the card."
        : "The barcode date of birth does not match the front of the card.",
  });

  const barcodeExpiry = parse.fields.DBA ? parseAamvaDate(parse.fields.DBA, order) : null;
  const expiryMatches = barcodeExpiry !== null && barcodeExpiry === input.expirationDate;
  out.push({
    id: "barcode_expiry",
    status: barcodeExpiry === null ? "info" : expiryMatches ? "pass" : "review",
    detail: barcodeExpiry === null
      ? "The barcode does not contain an expiry element (informational)."
      : expiryMatches
        ? "The barcode expiry date matches the front of the card."
        : "The barcode expiry date does not match the front of the card.",
  });

  const barcodeIssue = parse.fields.DBD ? parseAamvaDate(parse.fields.DBD, order) : null;
  const issueMatches = barcodeIssue !== null && barcodeIssue === input.issueDate;
  out.push({
    id: "barcode_issue_date",
    status: barcodeIssue === null ? "info" : issueMatches ? "pass" : "info",
    detail: barcodeIssue === null
      ? "The barcode does not contain an issue-date element (informational)."
      : issueMatches
        ? "The barcode issue date matches the front of the card."
        : "The barcode issue date differs from the front of the card (informational).",
  });

  const sexMap: Record<string, string> = { "1": "M", "2": "F", "9": "X" };
  const barcodeSex = parse.fields.DBC ? sexMap[parse.fields.DBC] ?? null : null;
  const sexMatches = barcodeSex !== null && barcodeSex === input.sex;
  out.push({
    id: "barcode_sex",
    status: barcodeSex === null ? "info" : barcodeSex === "X" ? "info" : sexMatches ? "pass" : "info",
    detail: barcodeSex === null
      ? "The barcode does not contain a sex element (informational)."
      : barcodeSex === "X"
        ? "The barcode sex is 'not specified' (informational)."
        : sexMatches
          ? "The barcode sex matches the front of the card."
          : "The barcode sex differs from the front of the card (informational).",
  });

  const barcodeAddressState = parse.fields.DAJ ?? null;
  out.push({
    id: "barcode_address_state",
    status: barcodeAddressState === null ? "info" : barcodeAddressState.toUpperCase() === input.issuingState.toUpperCase() ? "pass" : "info",
    detail: barcodeAddressState === null
      ? "The barcode does not contain an address state (informational)."
      : barcodeAddressState.toUpperCase() === input.issuingState.toUpperCase()
        ? "The barcode address state matches the issuing state."
        : "The barcode address state differs from the issuing state (informational; people move).",
  });

  return out;
}
