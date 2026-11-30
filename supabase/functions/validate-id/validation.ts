import { z } from "npm:zod@3.25.76";
import { checkLicenseNumber, expectedNameCode, LICENSE_RE } from "./ilLicense.ts";
import { evaluateFormat, runNumberChecks, stateConfig, type NumberChecksInput } from "./stateRules/engine.ts";
import { compareBarcodeToForm, parseAamvaBarcode, type BarcodeComparison } from "./barcode.ts";

const stateCodes = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL",
  "GA", "HI", "IA", "ID", "IL", "IN", "KS", "KY", "LA", "ME",
  "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH",
  "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI",
  "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI",
  "WY",
] as const;

export const validationConfig = {
  minimumAgeAtIssue: 15,
  heightInches: { min: 36, max: 96 },
  weightPounds: { min: 50, max: 500 },
  secretaryOfState: [
    { name: "Jesse White", from: "2000-01-01", through: "2023-01-08" },
    { name: "Alexi Giannoulias", from: "2023-01-09", through: null },
  ],
  classDescriptions: {
    D: "Single Veh GVWR 16000 or Less Except Cycles",
    A: "Any combination of vehicles with a GVWR over 26000 pounds",
    B: "Any single vehicle with a GVWR over 26000 pounds",
    C: "Any single vehicle with a GVWR of 16001 through 26000 pounds",
    M: "Motorcycle",
  },
} as const;

const optionalText = z.string().trim().max(120).optional().default("");
const optionalShortText = z.string().trim().max(40).optional().default("");

const baseInputSchema = z.object({
  issuingState: z.enum(stateCodes).default("IL"),
  verificationScope: z.enum(["front", "back", "both"]).default("both"),
  lastName: optionalText,
  firstName: optionalText,
  licenseNumber: optionalShortText,
  dateOfBirth: optionalShortText,
  sex: z.enum(["M", "F", "X"]).optional().default("M"),
  issueDate: optionalShortText,
  expirationDate: optionalShortText,
  documentDiscriminator: optionalShortText,
  secretaryOfState: optionalText,
  licenseClass: optionalShortText,
  frontEndorsements: optionalText,
  frontRestrictions: optionalText,
  limitedTerm: z.boolean().default(false),
  realId: z.boolean().default(false),
  heightInches: optionalShortText,
  weightPounds: optionalShortText,
  backLicenseNumber: optionalShortText,
  backFormSeriesCode: optionalShortText,
  backRevDate: optionalShortText,
  backDateOfBirth: optionalShortText,
  backClassDescription: optionalText,
  backEndorsements: optionalText,
  backRestrictions: optionalText,
  barcodeText: z.string().max(4000).optional().default(""),
});

export const inputSchema = baseInputSchema.superRefine((input, context) => {
  const frontFields: Array<keyof ValidationInput> = [
    "lastName", "firstName", "licenseNumber", "dateOfBirth", "issueDate", "expirationDate",
    "licenseClass", "frontEndorsements", "frontRestrictions",
  ];
  if (input.issuingState === "IL") {
    frontFields.push("documentDiscriminator", "secretaryOfState");
  }
  const backFields: Array<keyof ValidationInput> = [
    "backLicenseNumber", "backFormSeriesCode", "backRevDate", "backDateOfBirth",
    "backClassDescription", "backEndorsements", "backRestrictions",
  ];
  const requiredFields = input.verificationScope === "front"
    ? frontFields
    : input.verificationScope === "back"
      ? backFields
      : [...frontFields, ...backFields];
  for (const field of requiredFields) {
    if (typeof input[field] === "string" && !input[field].trim()) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: "Required for the selected verification mode." });
    }
  }
});

export type ValidationInput = z.infer<typeof baseInputSchema>;
export type VerificationScope = "front" | "back" | "both";
export type CheckResult = "pass" | "fail" | "skipped" | "review" | "info";
export type CheckGroup = "front" | "front_back";

export interface ValidationCheck {
  id: string;
  name: string;
  result: CheckResult;
  detail: string;
  group: CheckGroup;
  heuristic?: boolean;
  expected?: string;
  found?: string;
}

export interface ValidationResponse {
  status: "passed" | "failed" | "review";
  checks: ValidationCheck[];
  coverage?: "high" | "medium" | "low";
  confidence?: "high" | "medium" | "low";
}

function normalizeLetters(value: string): string {
  return value.toUpperCase().replace(/[^A-Z]/g, "");
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

function normalizeLicense(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, "");
}

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  if (formatIsoDate(date) !== value) return null;
  return date;
}

function parseUsDate(value: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  return parseIsoDate(`${match[3]}-${match[1]}-${match[2]}`);
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatUsDate(date: Date): string {
  return `${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}${date.getUTCFullYear()}`;
}

function formatDdDate(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}

function getAgeAtDate(dateOfBirth: Date, dateOfIssue: Date): number {
  let age = dateOfIssue.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const birthdayThisYear = new Date(Date.UTC(
    dateOfIssue.getUTCFullYear(),
    dateOfBirth.getUTCMonth(),
    dateOfBirth.getUTCDate(),
  ));
  if (dateOfIssue < birthdayThisYear) age -= 1;
  return age;
}

function makeCheck(
  group: CheckGroup,
  id: string,
  name: string,
  result: CheckResult,
  detail: string,
  heuristic?: boolean,
): ValidationCheck {
  const base = { id, name, result, detail, group };
  return heuristic === undefined ? base : { ...base, heuristic };
}

function responseForChecks(checks: ValidationCheck[]): ValidationResponse {
  const anyFail = checks.some((check) => check.result === "fail");
  const anyReviewOrSkipped = checks.some((check) => check.result === "review" || check.result === "skipped");
  const status: ValidationResponse["status"] = anyFail
    ? "failed"
    : anyReviewOrSkipped
      ? "review"
      : "passed";
  return { status, checks };
}

function validateBackOnly(input: ValidationInput, now: Date): ValidationResponse {
  const checks: ValidationCheck[] = [];
  const isIl = input.issuingState === "IL";
  const compactNumber = normalizeLicense(input.backLicenseNumber);
  const backNumberPass = isIl
    ? /^[A-Z]\d{11}$/.test(compactNumber)
    : evaluateFormat(input.issuingState, compactNumber)?.status !== "review";
  const numberDetail = isIl
    ? backNumberPass
      ? "The back license number has the expected letter-plus-digit format."
      : "Expected the back number without dashes in a letter-plus-11-digit format."
    : (() => {
        const outcome = evaluateFormat(input.issuingState, compactNumber);
        if (!outcome) return "No format rules are configured for this state.";
        if (outcome.status === "pass") return "The back license number matches the configured primary format.";
        if (outcome.status === "info") return "The back license number matches an older or less common format.";
        return "The back license number does not match the configured formats; needs manual review.";
      })();
  checks.push(makeCheck(
    "front_back",
    "back_license_number",
    "Printed license number",
    backNumberPass ? "pass" : isIl ? "fail" : "review",
    numberDetail,
  ));

  const backDob = parseUsDate(input.backDateOfBirth);
  checks.push(makeCheck("front_back", "back_date_of_birth", "Printed date of birth", backDob ? "pass" : "fail", backDob ? "The back date of birth is a valid date." : "Expected the back DOB in MM/DD/YYYY format."));

  if (!isIl) {
    checks.push(makeCheck("front_back", "class_mapping", "Class description", "skipped", "No class-description mapping is configured for this state."));
  } else {
    const knownClass = Object.values(validationConfig.classDescriptions).some((description) => normalizeText(description) === normalizeText(input.backClassDescription));
    checks.push(makeCheck("front_back", "class_mapping", "Class description", knownClass ? "pass" : "skipped", knownClass ? "The back class description is recognized." : "The front class was not provided, so the back class mapping needs manual review."));
  }
  checks.push(makeCheck("front_back", "endorsements", "Endorsements", "pass", "The back endorsement value was recorded for standalone review."));
  checks.push(makeCheck("front_back", "restrictions", "Restrictions", "pass", "The back restriction value was recorded for standalone review."));

  if (!isIl) {
    checks.push(makeCheck("front_back", "form_series_code", "Form/series code", "skipped", "No form/series code rules are configured for this state."));
  } else {
    const formCodeMatches = /^ILSORL\d{2}$/.test(input.backFormSeriesCode.toUpperCase());
    checks.push(makeCheck("front_back", "form_series_code", "Form/series code", "pass", formCodeMatches ? "The form/series code matches ILSORL##." : `Warning: ${input.backFormSeriesCode} does not match the expected ILSORL## pattern.`));
  }
  const revDate = parseUsDate(input.backRevDate);
  const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);
  const revDateIsPast = Boolean(revDate && revDate < today);
  checks.push(makeCheck("front_back", "revision_date", "Revision date", revDateIsPast ? "pass" : isIl ? "fail" : "skipped", revDateIsPast ? "The revision date is valid and in the past." : isIl ? "The revision date must be a valid date in the past." : "No revision-date rule is configured for this state."));

  return responseForChecks(checks);
}

export function validateInput(input: ValidationInput, now: Date = new Date()): ValidationResponse {
  if (input.verificationScope === "back") return validateBackOnly(input, now);

  const isIl = input.issuingState === "IL";
  const licenseNumber = input.licenseNumber.toUpperCase();
  const dateOfBirth = parseIsoDate(input.dateOfBirth);
  const issueDate = parseIsoDate(input.issueDate);
  const expirationDate = parseIsoDate(input.expirationDate);
  const checks: ValidationCheck[] = [];

  if (isIl) {
    const licenseFormat = LICENSE_RE.test(licenseNumber);
    const licenseChecks = dateOfBirth
      ? checkLicenseNumber(licenseNumber, input.lastName, input.dateOfBirth, input.sex)
      : [];
    const helperCheck = (id: string) => licenseChecks.find((check) => check.id === id);
    const formatCheck = helperCheck("format");
    const formatResult = formatCheck?.result ?? (licenseFormat ? "pass" : "fail");
    const formatDetail = formatCheck?.detail ?? (licenseFormat ? "Matches A123-4567-8901." : "Expected format A123-4567-8901.");
    checks.push(makeCheck("front", "license_format", "License number format", formatResult, formatDetail));

    const expectedFirstLetter = normalizeLetters(input.lastName)[0];
    const firstLetterPass = Boolean(expectedFirstLetter && licenseNumber[0] === expectedFirstLetter);
    checks.push(makeCheck(
      "front",
      "first_letter",
      "Last-name initial",
      firstLetterPass ? "pass" : "fail",
      firstLetterPass
        ? `The license starts with ${expectedFirstLetter}, matching the last name.`
        : `Expected the license to start with ${expectedFirstLetter ?? "the last-name initial"}, found ${licenseNumber[0] ?? "no letter"}.`,
    ));

    const nameCheck = helperCheck("name_code");
    const expectedName = expectedNameCode(input.lastName);
    const actualName = licenseFormat ? licenseNumber.replace(/-/g, "").slice(0, 4) : "";
    const fallbackNamePass = licenseFormat && actualName === expectedName;
    checks.push(makeCheck(
      "front",
      "name_code",
      "Name code",
      nameCheck?.result ?? (licenseFormat ? (fallbackNamePass ? "pass" : "fail") : "skipped"),
      nameCheck?.detail ?? (licenseFormat
        ? fallbackNamePass
          ? `The license name code ${actualName} matches the last name.`
          : `Expected the name code ${expectedName}, found ${actualName}.`
        : `Expected the name code ${expectedName} after the license format is corrected.`),
    ));

    const birthCheck = helperCheck("birth_code");
    checks.push(makeCheck(
      "front",
      "birth_sex_code",
      "Birth and sex code",
      birthCheck?.result ?? "skipped",
      birthCheck?.detail ?? "The date of birth must be valid before the encoded value can be evaluated.",
    ));

    if (!issueDate) {
      checks.push(makeCheck("front", "secretary_of_state", "Secretary of State", "skipped", "The issue date is not valid, so the officeholder could not be evaluated."));
    } else {
      const office = validationConfig.secretaryOfState.find((entry) => {
        const afterStart = input.issueDate >= entry.from;
        const beforeEnd = entry.through === null || input.issueDate <= entry.through;
        return afterStart && beforeEnd;
      });
      if (!office) {
        checks.push(makeCheck("front", "secretary_of_state", "Secretary of State", "skipped", "The issue date is outside the configured officeholder table."));
      } else {
        const statePass = normalizeLetters(input.secretaryOfState) === normalizeLetters(office.name);
        checks.push(makeCheck(
          "front",
          "secretary_of_state",
          "Secretary of State",
          statePass ? "pass" : "fail",
          statePass ? `${office.name} was in office on the issue date.` : `Expected ${office.name} for the issue date, found ${input.secretaryOfState}.`,
        ));
      }
    }

    if (!issueDate) {
      checks.push(makeCheck("front", "dd_prefix", "Document discriminator prefix", "skipped", "The issue date is not valid, so the DD prefix could not be evaluated.", true));
    } else {
      const expectedPrefix = formatDdDate(issueDate);
      const ddPass = input.documentDiscriminator.toUpperCase().startsWith(expectedPrefix);
      checks.push(makeCheck(
        "front",
        "dd_prefix",
        "Document discriminator prefix",
        ddPass ? "pass" : "fail",
        ddPass ? `The DD starts with the issue date ${expectedPrefix}.` : `Expected the DD to start with ${expectedPrefix}, found ${input.documentDiscriminator}.`,
        true,
      ));
    }
  } else {
    const numberChecksInput: NumberChecksInput = {
      licenseNumber: input.licenseNumber,
      lastName: input.lastName,
      firstName: input.firstName,
      dateOfBirth: input.dateOfBirth,
      sex: input.sex,
      issueDate: input.issueDate,
    };
    const formatOutcome = evaluateFormat(input.issuingState, input.licenseNumber);
    if (formatOutcome) {
      checks.push(makeCheck("front", "license_format", "License number format", formatOutcome.status, formatOutcome.detail));
    }
    for (const stateCheck of runNumberChecks(input.issuingState, input.licenseNumber, numberChecksInput)) {
      const check = makeCheck("front", `state_${stateCheck.id}`, stateCheck.name, stateCheck.result, stateCheck.detail);
      checks.push(stateCheck.expected !== undefined
        ? { ...check, expected: stateCheck.expected, found: stateCheck.found }
        : check);
    }
  }

  if (!dateOfBirth || !issueDate || !expirationDate) {
    checks.push(makeCheck("front", "date_logic", "Date logic", "skipped", "One or more dates are invalid, so the date relationships need manual review."));
  } else {
    const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);
    const fifteenthBirthday = new Date(Date.UTC(issueDate.getUTCFullYear() - validationConfig.minimumAgeAtIssue, dateOfBirth.getUTCMonth(), dateOfBirth.getUTCDate()));
    const age = getAgeAtDate(dateOfBirth, issueDate);
    const failures: string[] = [];
    if (issueDate > today) failures.push("the issue date is in the future");
    if (expirationDate <= issueDate) failures.push("the expiration date is not after the issue date");
    if (age < validationConfig.minimumAgeAtIssue || issueDate < fifteenthBirthday) failures.push(`the holder was under ${validationConfig.minimumAgeAtIssue} at issue`);

    const birthdayWarning = !input.limitedTerm && (
      expirationDate.getUTCMonth() !== dateOfBirth.getUTCMonth() || expirationDate.getUTCDate() !== dateOfBirth.getUTCDate()
    );
    checks.push(makeCheck(
      "front",
      "date_logic",
      "Date logic",
      failures.length > 0 ? "fail" : "pass",
      failures.length > 0
        ? `${failures.join("; ")}.`
        : birthdayWarning
          ? "Dates are in a valid order. Warning: a non-limited-term expiration does not match the holder's birthday."
          : "The dates are valid, ordered correctly, and meet the minimum age rule.",
    ));
  }

  const height = input.heightInches ? Number(input.heightInches) : null;
  const weight = input.weightPounds ? Number(input.weightPounds) : null;
  if (!dateOfBirth || !issueDate || !expirationDate) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "skipped", "Valid dates are required before plausibility can be evaluated."));
  } else if (height === null || weight === null) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "skipped", "Height and weight were not supplied, so the physical-description ranges need manual review."));
  } else if (!Number.isInteger(height) || height < validationConfig.heightInches.min || height > validationConfig.heightInches.max) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "fail", `Height must be between ${validationConfig.heightInches.min} and ${validationConfig.heightInches.max} inches.`));
  } else if (!Number.isInteger(weight) || weight < validationConfig.weightPounds.min || weight > validationConfig.weightPounds.max) {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "fail", `Weight must be between ${validationConfig.weightPounds.min} and ${validationConfig.weightPounds.max} pounds.`));
  } else {
    checks.push(makeCheck("front", "basic_plausibility", "Basic plausibility", "pass", "The dates are valid and the height and weight are within configured ranges."));
  }

  const backDateOfBirth = parseUsDate(input.backDateOfBirth);
  const backRevDate = parseUsDate(input.backRevDate);
  const frontCompactLicense = normalizeLicense(input.licenseNumber);
  const backCompactLicense = normalizeLicense(input.backLicenseNumber);
  const numberMatches = backCompactLicense === frontCompactLicense;
  checks.push(makeCheck(
    "front_back",
    "back_license_number",
    "Printed license number",
    numberMatches ? "pass" : "fail",
    numberMatches ? "The front and back license numbers match." : `Expected the back number to match ${frontCompactLicense}, found ${backCompactLicense}.`,
  ));

  const dobMatches = Boolean(dateOfBirth && backDateOfBirth && formatUsDate(dateOfBirth) === formatUsDate(backDateOfBirth));
  checks.push(makeCheck(
    "front_back",
    "back_date_of_birth",
    "Printed date of birth",
    dobMatches ? "pass" : "fail",
    dobMatches ? "The front and back dates of birth match." : `Expected the back DOB to match ${dateOfBirth ? formatUsDate(dateOfBirth) : input.dateOfBirth}, found ${input.backDateOfBirth}.`,
  ));

  const classKey = normalizeText(input.licenseClass);
  const expectedClassDescription = isIl ? validationConfig.classDescriptions[classKey as keyof typeof validationConfig.classDescriptions] : undefined;
  if (!expectedClassDescription) {
    checks.push(makeCheck("front_back", "class_mapping", "Class description", "skipped", isIl ? `Class ${input.licenseClass} is not in the configured class mapping.` : "No class-description mapping is configured for this state."));
  } else {
    const classMatches = normalizeText(input.backClassDescription) === normalizeText(expectedClassDescription);
    checks.push(makeCheck(
      "front_back",
      "class_mapping",
      "Class description",
      classMatches ? "pass" : "fail",
      classMatches ? `The back description matches class ${classKey}.` : `Expected ${expectedClassDescription}, found ${input.backClassDescription}.`,
    ));
  }

  const endorsementsMatch = normalizeText(input.frontEndorsements) === normalizeText(input.backEndorsements);
  checks.push(makeCheck("front_back", "endorsements", "Endorsements", endorsementsMatch ? "pass" : "fail", endorsementsMatch ? "Front and back endorsements match." : `Expected ${input.frontEndorsements} on the back, found ${input.backEndorsements}.`));

  const restrictionsMatch = normalizeText(input.frontRestrictions) === normalizeText(input.backRestrictions);
  checks.push(makeCheck("front_back", "restrictions", "Restrictions", restrictionsMatch ? "pass" : "fail", restrictionsMatch ? "Front and back restrictions match." : `Expected ${input.frontRestrictions} on the back, found ${input.backRestrictions}.`));

  if (isIl) {
    const formCodeMatches = /^ILSORL\d{2}$/.test(input.backFormSeriesCode.toUpperCase());
    checks.push(makeCheck(
      "front_back",
      "form_series_code",
      "Form/series code",
      "pass",
      formCodeMatches ? "The form/series code matches ILSORL##." : `Warning: ${input.backFormSeriesCode} does not match the expected ILSORL## pattern.`,
    ));
  } else {
    checks.push(makeCheck("front_back", "form_series_code", "Form/series code", "skipped", "No form/series code rules are configured for this state."));
  }

  const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);
  const revDateIsPast = Boolean(backRevDate && backRevDate < today);
  checks.push(makeCheck(
    "front_back",
    "revision_date",
    "Revision date",
    revDateIsPast ? "pass" : isIl ? "fail" : "skipped",
    revDateIsPast ? "The revision date is valid and in the past." : isIl ? "The revision date must be a valid date in the past." : "No revision-date rule is configured for this state.",
  ));

  const scopedChecks = input.verificationScope === "front"
    ? checks.filter((check) => check.group === "front")
    : checks;

  // Barcode and cross-field date checks (Prompt 2). Only run in non-front
  // scopes when a barcode payload was supplied.
  const withBarcode = (response: ValidationResponse): ValidationResponse => {
    const barcodeChecks: ValidationCheck[] = [];
    if (input.barcodeText.trim()) {
      const parse = parseAamvaBarcode(input.barcodeText);
      const config = stateConfig(input.issuingState);
      const comparisons: BarcodeComparison[] = config
        ? compareBarcodeToForm(parse, {
            licenseNumber: input.licenseNumber,
            lastName: input.lastName,
            firstName: input.firstName,
            sex: input.sex,
            dateOfBirth: input.dateOfBirth,
            expirationDate: input.expirationDate,
            issueDate: input.issueDate,
            issuingState: input.issuingState,
            expectedIin: config.iin,
          })
        : [];
      for (const comparison of comparisons) {
        barcodeChecks.push(makeCheck("front_back", comparison.id, comparisonTitle(comparison.id), comparison.status, comparison.detail));
      }
    }
    // Cross-field date checks (always run for front or both scopes).
    barcodeChecks.push(...crossFieldDateChecks(input, now));

    const merged = [...scopedChecks, ...barcodeChecks];
    const anyFail = merged.some((check) => check.result === "fail");
    const anyReviewOrSkipped = merged.some((check) => check.result === "review" || check.result === "skipped");
    return {
      status: anyFail ? "failed" : anyReviewOrSkipped ? "review" : "passed",
      checks: merged,
      ...response.confidence ? { confidence: response.confidence } : {},
    };
  };

  const response = responseForChecks(scopedChecks);
  const config = isIl ? null : stateConfig(input.issuingState);
  return withBarcode(config ? { ...response, confidence: config.confidence } : response);
}

function comparisonTitle(id: string): string {
  const titles: Record<string, string> = {
    barcode_read: "Barcode read",
    barcode_iin: "Barcode issuer ID (IIN)",
    barcode_number: "Barcode licence number",
    barcode_last_name: "Barcode last name",
    barcode_first_name: "Barcode first name",
    barcode_dob: "Barcode date of birth",
    barcode_expiry: "Barcode expiry date",
    barcode_issue_date: "Barcode issue date",
    barcode_sex: "Barcode sex",
    barcode_address_state: "Barcode address state",
  };
  return titles[id] ?? id;
}

function crossFieldDateChecks(input: ValidationInput, now: Date): ValidationCheck[] {
  const out: ValidationCheck[] = [];
  const birth = parseIsoDate(input.dateOfBirth);
  const issue = parseIsoDate(input.issueDate);
  const expiry = parseIsoDate(input.expirationDate);
  const today = new Date(`${formatIsoDate(now)}T00:00:00.000Z`);

  const datesReal = [birth, issue, expiry].every((d) => d !== null);
  out.push(makeCheck(
    "front_back",
    "dates_real",
    "Dates are real calendar dates",
    datesReal ? "pass" : "review",
    datesReal ? "All provided dates are valid calendar dates." : "One or more dates are not valid calendar dates.",
  ));

  if (birth && issue) {
    const ordered = birth < issue && issue <= today;
    out.push(makeCheck(
      "front_back",
      "date_order",
      "Birth before issue, issue not in future",
      ordered ? "pass" : "review",
      ordered ? "The birth date is before the issue date, and the issue date is not in the future." : "The birth/issue date order is wrong, or the issue date is in the future.",
    ));
  } else {
    out.push(makeCheck("front_back", "date_order", "Birth before issue, issue not in future", "skipped", "Birth or issue date missing."));
  }

  if (issue && expiry) {
    if (expiry <= issue) {
      out.push(makeCheck("front_back", "expiry_after_issue", "Expiry after issue date", "review", "The expiry date is not after the issue date."));
    } else if (expiry < today) {
      out.push(makeCheck("front_back", "expiry_after_issue", "Expiry after issue date", "review", "Expired: the card's expiry date has passed."));
    } else {
      out.push(makeCheck("front_back", "expiry_after_issue", "Expiry after issue date", "pass", "The expiry date is after the issue date and the card is not expired."));
    }
  } else {
    out.push(makeCheck("front_back", "expiry_after_issue", "Expiry after issue date", "skipped", "Issue or expiry date missing."));
  }

  if (birth && issue) {
    const age = getAgeAtDate(birth, issue);
    out.push(makeCheck(
      "front_back",
      "age_at_issue",
      "Age at issue",
      age < 14 ? "review" : "pass",
      age < 14 ? `The holder was ${age} at issue; under 14 needs manual review.` : `The holder was ${age} at issue.`,
    ));
  } else {
    out.push(makeCheck("front_back", "age_at_issue", "Age at issue", "skipped", "Birth or issue date missing."));
  }

  return out;
}
