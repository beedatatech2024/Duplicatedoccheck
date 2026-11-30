// Config-driven interpreter for the versioned rules file (rules.v1.json).
// Every non-IL state runs through this engine; there is no per-state if/else.
import { rulesV1 } from "./rules.v1.ts";
import type { CheckResult } from "./checkTypes.ts";

export type SupportedState = keyof typeof rulesV1;

export interface RuleCheck {
  id: string;
  prefix?: string;
  note?: string;
  positions?: string;
  slice?: [number, number];
  multiplier?: number;
  female_offset?: number;
  only_if_issued_before?: string;
  only_if_format?: string;
  cutover?: string;
  on_or_after?: string;
  layout?: string;
}

export interface StateConfig {
  name: string;
  iin: string;
  confidence: "high" | "medium" | "low";
  primary: string[];
  alternate: string[];
  checks: RuleCheck[];
}

export const rules = rulesV1 as Record<SupportedState, StateConfig>;

export function stateConfig(state: string): StateConfig | null {
  return state in rules ? rules[state as SupportedState] : null;
}

export interface NumberChecksInput {
  licenseNumber: string;
  lastName: string;
  firstName: string;
  dateOfBirth: string; // ISO yyyy-mm-dd
  sex: "M" | "F" | "X";
  issueDate: string; // ISO yyyy-mm-dd or ""
}

export interface RuleCheckResult {
  id: string;
  name: string;
  result: CheckResult | "info";
  detail: string;
  expected?: string;
  found?: string;
}

export type RuleStatus = "pass" | "fail" | "skipped" | "review" | "info";

const SOUNDEX_MAP: Record<string, string> = {
  B: "1", F: "1", P: "1", V: "1",
  C: "2", G: "2", J: "2", K: "2", Q: "2", S: "2", X: "2", Z: "2",
  D: "3", T: "3",
  L: "4",
  M: "5", N: "5",
  R: "6",
};

export function soundex(name: string): string {
  const letters = cleanName(name);
  if (!letters) return "";
  const first = letters[0];
  let out = first;
  let prev = SOUNDEX_MAP[first] ?? "";
  for (let i = 1; i < letters.length && out.length < 4; i++) {
    const ch = letters[i];
    const code = SOUNDEX_MAP[ch] ?? "";
    if (code) {
      if (code !== prev) out += code;
      prev = code;
    } else if (ch !== "H" && ch !== "W") {
      prev = "";
    }
  }
  return out.padEnd(4, "0");
}

function cleanName(name: string): string {
  return name.toUpperCase().replace(/[\s'-]/g, "").replace(/[^A-Z]/g, "");
}

export function normalizeLicenseNumber(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, "");
}

function fullMatch(pattern: string, value: string): boolean {
  return new RegExp(`^(?:${pattern})$`).test(value);
}

function result(id: string, name: string, result: RuleStatus, detail: string, expected?: string, found?: string): RuleCheckResult {
  return expected === undefined ? { id, name, result, detail } : { id, name, result, detail, expected, found };
}

function parseIso(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function extractNamePart(positions: string | undefined): { start: number; end: number } | null {
  const match = /characters?\s+(\d+)\s*-\s*(\d+)/i.exec(positions ?? "");
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : null;
}

function checkResultForSlices(input: NumberChecksInput): { birth: { y: string; m: string; d: string } | null; sexIsFemale: boolean; sexUnknown: boolean } {
  const dobMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.dateOfBirth);
  return {
    birth: dobMatch ? { y: dobMatch[1], m: dobMatch[2], d: dobMatch[3] } : null,
    sexIsFemale: input.sex === "F",
    sexUnknown: input.sex !== "M" && input.sex !== "F",
  };
}

function runSingleCheck(check: RuleCheck, number: string, input: NumberChecksInput, formatMatched: (pattern: string) => boolean): RuleCheckResult | null {
  const birthInfo = checkResultForSlices(input);
  const birth = birthInfo.birth;

  switch (check.id) {
    case "number_note":
      return result(check.id, "Number note", "info", check.note ?? "");

    case "expected_prefix": {
      const hasLetters = /[A-Z]/.test(number);
      const prefixIsDigit = /^\d+$/.test(check.prefix ?? "");
      if (!hasLetters && !prefixIsDigit) return null;
      const found = number.slice(0, (check.prefix ?? "").length);
      const matches = number.startsWith(check.prefix ?? "");
      return result(check.id, "Expected prefix", matches ? "pass" : "review",
        matches ? `The number starts with the expected prefix "${check.prefix}".` : `The number does not start with the expected prefix "${check.prefix}".`,
        check.prefix, found || "(empty)");
    }

    case "first_letter_is_last_name_initial": {
      const initial = cleanName(input.lastName)[0];
      if (!initial || !number) return result(check.id, "Last-name initial", "skipped", "The last name or licence number is missing, so the initial cannot be compared.");
      const found = number[0];
      const matches = found === initial;
      return result(check.id, "Last-name initial", matches ? "pass" : "review",
        matches ? `The number starts with "${initial}", matching the last name.` : `The number starts with "${found}" but the last name begins with "${initial}".`,
        initial, found);
    }

    case "soundex_last_name": {
      if (birthInfo.sexUnknown) return result(check.id, "Soundex name code", "skipped", "Sex is not specified, so the encoded name check is skipped.");
      if (!input.lastName.trim()) return result(check.id, "Soundex name code", "skipped", "The last name is missing, so the Soundex check is skipped.");
      const part = extractNamePart(check.positions);
      if (!part) return result(check.id, "Soundex name code", "skipped", "The config does not specify usable character positions.");
      const expected = soundex(input.lastName);
      const found = number.slice(part.start, part.end);
      if (found.length < 4) return result(check.id, "Soundex name code", "skipped", "The licence number is too short for the configured Soundex positions.");
      const matches = found === expected;
      return result(check.id, "Soundex name code", matches ? "pass" : "review",
        matches ? `Characters ${part.start}-${part.end} equal the Soundex code of the last name.` : `Characters ${part.start}-${part.end} do not equal the Soundex code of the last name.`,
        expected, found);
    }

    case "birth_year": {
      if (!check.slice) return result(check.id, "Birth year digits", "skipped", "The config does not specify a slice.");
      if (!birth) return result(check.id, "Birth year digits", "skipped", "The date of birth is missing or invalid.");
      const expected = birth.y.slice(2);
      const found = number.slice(check.slice[0], check.slice[1]);
      const matches = found === expected;
      return result(check.id, "Birth year digits", matches ? "pass" : "review",
        matches ? `Characters ${check.slice[0]}-${check.slice[1]} match the two-digit birth year.` : `Characters ${check.slice[0]}-${check.slice[1]} do not match the two-digit birth year.`,
        expected, found || "(empty)");
    }

    case "month_day_sex": {
      if (!check.slice || !check.multiplier) return result(check.id, "Birth month, day and sex code", "skipped", "The config is missing slice or multiplier.");
      if (!birth) return result(check.id, "Birth month, day and sex code", "skipped", "The date of birth is missing or invalid.");
      if (birthInfo.sexUnknown) return result(check.id, "Birth month, day and sex code", "skipped", "Sex is not specified, so this check is skipped.");
      const expectedNum = (Number(birth.m) - 1) * check.multiplier + Number(birth.d) + (birthInfo.sexIsFemale ? (check.female_offset ?? 0) : 0);
      const expected = String(expectedNum).padStart(check.slice[1] - check.slice[0], "0");
      const found = number.slice(check.slice[0], check.slice[1]);
      const matches = found === expected;
      return result(check.id, "Birth month, day and sex code", matches ? "pass" : "review",
        matches ? `Characters ${check.slice[0]}-${check.slice[1]} match the encoded birth date and sex.` : `Characters ${check.slice[0]}-${check.slice[1]} do not match the encoded birth date and sex.`,
        expected, found || "(empty)");
    }

    case "nj_birth_month_sex": {
      if (!check.slice) return result(check.id, "Birth month and sex code", "skipped", "The config does not specify a slice.");
      if (!birth) return result(check.id, "Birth month and sex code", "skipped", "The date of birth is missing or invalid.");
      if (birthInfo.sexUnknown) return result(check.id, "Birth month and sex code", "skipped", "Sex is not specified, so this check is skipped.");
      const expectedNum = Number(birth.m) + (birthInfo.sexIsFemale ? (check.female_offset ?? 0) : 0);
      const expected = String(expectedNum).padStart(check.slice[1] - check.slice[0], "0");
      const found = number.slice(check.slice[0], check.slice[1]);
      const matches = found === expected;
      return result(check.id, "Birth month and sex code", matches ? "pass" : "review",
        matches ? `Characters ${check.slice[0]}-${check.slice[1]} match the birth month and sex.` : `Characters ${check.slice[0]}-${check.slice[1]} do not match the birth month and sex.`,
        expected, found || "(empty)");
    }

    case "letters_from_last_name": {
      if (!check.slice) return result(check.id, "Letters from last name", "skipped", "The config does not specify a slice.");
      const expected = cleanName(input.lastName).slice(0, check.slice[1] - check.slice[0]);
      if (!expected) return result(check.id, "Letters from last name", "skipped", "The last name is missing.");
      const found = number.slice(check.slice[0], check.slice[1]);
      const matches = found === expected;
      return result(check.id, "Letters from last name", matches ? "pass" : "info",
        matches ? `Characters ${check.slice[0]}-${check.slice[1]} match the first letters of the last name.` : `Characters ${check.slice[0]}-${check.slice[1]} do not match the first letters of the last name (informational).`,
        expected, found || "(empty)");
    }

    case "mt_13_digit_dob": {
      if (!check.only_if_format || !formatMatched(check.only_if_format)) return null;
      if (!birth) return result(check.id, "Montana 13-digit birth layout", "skipped", "The date of birth is missing or invalid.");
      const month = number.slice(0, 2);
      const year = number.slice(5, 9);
      const marker = number.slice(9, 11);
      const day = number.slice(11, 13);
      const matches = month === birth.m && year === birth.y && marker === "41" && day === birth.d;
      return result(check.id, "Montana 13-digit birth layout", matches ? "pass" : "review",
        matches ? "The 13-digit number encodes the birth month, year, constant 41 and day as expected." : "The 13-digit number does not follow the expected MM .. YYYY 41 DD birth layout.",
        `${birth.m}..${birth.y}41${birth.d}`, `${month}..${year}${marker}${day}`);
    }

    case "nh_old_dob": {
      if (!check.only_if_format || !formatMatched(check.only_if_format)) return null;
      if (!birth) return result(check.id, "New Hampshire legacy birth layout", "skipped", "The date of birth is missing or invalid.");
      const month = number.slice(0, 2);
      const year = number.slice(5, 7);
      const day = number.slice(7, 9);
      const matches = month === birth.m && year === birth.y.slice(2) && day === birth.d;
      return result(check.id, "New Hampshire legacy birth layout", matches ? "pass" : "review",
        matches ? "The legacy format encodes the birth month, year and day as expected." : "The legacy format does not match the birth date.",
        `${birth.m}..${birth.y.slice(2)}${birth.d}`, `${month}..${year}${day}`);
    }

    case "format_by_issue_date": {
      const issue = parseIso(input.issueDate);
      if (!issue || !check.cutover || !check.on_or_after) return result(check.id, "Format by issue date", "skipped", "No issue date was provided, so the format-by-date rule is skipped.");
      const cutover = parseIso(check.cutover);
      if (!cutover) return result(check.id, "Format by issue date", "skipped", "The config cutover date is invalid.");
      if (issue < cutover) return result(check.id, "Format by issue date", "info", `Issued before ${check.cutover}; the pre-cutover format is acceptable.`);
      const matches = formatMatched(check.on_or_after);
      return result(check.id, "Format by issue date", matches ? "pass" : "info",
        matches ? `Issued on or after ${check.cutover}, and the number matches the post-cutover format.` : `Issued on or after ${check.cutover}, but the number does not match the post-cutover format (informational).`);
    }

    default:
      return result(check.id, check.id, "skipped", "This check id is not implemented.");
  }
}

function gate(check: RuleCheck, input: NumberChecksInput, formatMatched: (pattern: string) => boolean): RuleCheckResult | "gated" | null {
  if (check.only_if_issued_before) {
    const issue = parseIso(input.issueDate);
    const cutoff = parseIso(check.only_if_issued_before);
    if (!issue || !cutoff) {
      return result(check.id, "Gate", "skipped", "No issue date was provided, so this check is skipped.");
    }
    if (issue >= cutoff) return "gated";
  }
  if (check.only_if_format && !formatMatched(check.only_if_format)) return "gated";
  return null;
}

export function runNumberChecks(state: string, rawNumber: string, input: NumberChecksInput): RuleCheckResult[] {
  const config = stateConfig(state);
  if (!config) return [];

  const number = normalizeLicenseNumber(rawNumber);
  const formatMatched = (pattern: string) => fullMatch(pattern, number);
  const out: RuleCheckResult[] = [];

  for (const check of config.checks) {
    const gateResult = gate(check, input, formatMatched);
    if (gateResult === "gated") continue;
    if (gateResult) { out.push(gateResult); continue; }
    const single = runSingleCheck(check, number, input, formatMatched);
    if (single) out.push(single);
  }
  return out;
}

export interface FormatOutcome {
  status: "pass" | "info" | "review";
  detail: string;
  confidence: StateConfig["confidence"];
}

export function evaluateFormat(state: string, rawNumber: string): FormatOutcome | null {
  const config = stateConfig(state);
  if (!config) return null;
  const number = normalizeLicenseNumber(rawNumber);
  if (!number) {
    return { status: "review", detail: "No licence number was provided, so the format could not be checked.", confidence: config.confidence };
  }

  if (config.primary.some((p) => fullMatch(p, number))) {
    return { status: "pass", detail: `Matches the primary ${config.name} licence number format.`, confidence: config.confidence };
  }
  if (config.alternate.some((p) => fullMatch(p, number))) {
    return { status: "info", detail: "Matches an older or less common format.", confidence: config.confidence };
  }
  return { status: "review", detail: `Does not match the configured ${config.name} formats; needs manual review.`, confidence: config.confidence };
}
