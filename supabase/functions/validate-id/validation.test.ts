import { validateInput, type ValidationInput } from "./validation.ts";
import { evaluateFormat } from "./stateRules/engine.ts";

const consistentCase: ValidationInput = {
  issuingState: "IL",
  verificationScope: "both",
  lastName: "SIDDU MAGADI",
  firstName: "VENKATA",
  licenseNumber: "S352-1009-2688",
  dateOfBirth: "1992-03-26",
  sex: "F",
  issueDate: "2020-04-01",
  expirationDate: "2024-03-26",
  documentDiscriminator: "20200401-IL-01",
  secretaryOfState: "Jesse White",
  licenseClass: "D",
  frontEndorsements: "NONE",
  frontRestrictions: "NONE",
  limitedTerm: false,
  realId: false,
  barcodeText: "",
  heightInches: "68",
  weightPounds: "170",
  backLicenseNumber: "S35210092688",
  backFormSeriesCode: "ILSORL01",
  backRevDate: "01/01/2020",
  backDateOfBirth: "03/26/1992",
  backClassDescription: "Single Veh GVWR 16000 or Less Except Cycles",
  backEndorsements: "NONE",
  backRestrictions: "NONE",
  barcodeText: "",
};

const inconsistentCase: ValidationInput = {
  ...consistentCase,
  licenseNumber: "A123-1000-0000",
  documentDiscriminator: "20190101-IL-01",
  secretaryOfState: "Alexi Giannoulias",
};

function checkResult(input: ValidationInput, id: string): string {
  const check = validateInput(input, new Date("2024-01-01T00:00:00.000Z")).checks.find((item) => item.id === id);
  if (!check) throw new Error(`Missing check: ${id}`);
  return check.result;
}

Deno.test("consistent sample passes every printed-field check", () => {
  const result = validateInput(consistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
  for (const check of result.checks) {
    if (check.result !== "pass") throw new Error(`${check.id} did not pass`);
  }
});

Deno.test("front-only mode passes on front checks alone", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "front" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
  if (result.checks.some((check) => check.group !== "front")) throw new Error("Non-front checks leaked into front-only mode");
});

Deno.test("back-only mode passes standalone back data", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "back" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "passed") throw new Error(`Expected passed, got ${result.status}`);
  if (result.checks.some((check) => check.group === "front")) throw new Error("Front checks leaked into back-only mode");
});

Deno.test("back-only mode fails on invalid back data", () => {
  const result = validateInput({ ...consistentCase, verificationScope: "back", backLicenseNumber: "12345", backRevDate: "01/01/2030" }, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
});

Deno.test("each Illinois consistency check identifies the incorrect sample", () => {
  const result = validateInput(inconsistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (result.status !== "failed") throw new Error(`Expected failed, got ${result.status}`);
  for (const id of ["first_letter", "name_code", "birth_sex_code", "secretary_of_state", "dd_prefix"]) {
    if (checkResult(inconsistentCase, id) !== "fail") throw new Error(`${id} should fail`);
  }
  if (checkResult(inconsistentCase, "license_format") !== "pass") throw new Error("format should pass");
  if (checkResult(inconsistentCase, "date_logic") !== "pass") throw new Error("date logic should pass");
  if (checkResult(inconsistentCase, "basic_plausibility") !== "pass") throw new Error("basic plausibility should pass");
});

const gaCase: ValidationInput = {
  ...consistentCase,
  issuingState: "GA",
  licenseNumber: "123456789",
  documentDiscriminator: "",
  secretaryOfState: "",
  backLicenseNumber: "123456789",
  backFormSeriesCode: "GASORL01",
  backClassDescription: "Class C",
};

const txCase: ValidationInput = {
  ...gaCase,
  issuingState: "TX",
  licenseNumber: "12345678",
  backLicenseNumber: "12345678",
  documentDiscriminator: "",
  secretaryOfState: "",
};

function checkResultFor(input: ValidationInput, id: string): { result: string; detail: string } {
  const check = validateInput(input, new Date("2024-01-01T00:00:00.000Z")).checks.find((item) => item.id === id);
  if (!check) throw new Error(`Missing check: ${id}`);
  return { result: check.result, detail: check.detail };
}

Deno.test("Georgia primary nine-digit format passes", () => {
  const result = validateInput(gaCase, new Date("2024-01-01T00:00:00.000Z"));
  if (checkResult(gaCase, "license_format") !== "pass") throw new Error("GA format should pass");
  if (result.checks.some((check) => check.id === "secretary_of_state" || check.id === "dd_prefix")) throw new Error("Illinois-only checks should not run for GA");
  if (result.confidence !== "medium") throw new Error("GA confidence should be medium");
});

Deno.test("Georgia older seven-digit format returns info", () => {
  const input = { ...gaCase, licenseNumber: "1234567", backLicenseNumber: "1234567" };
  if (checkResultFor(input, "license_format").result !== "info") throw new Error("GA 7-digit format should be info");
});

Deno.test("Georgia unmatched format reviews", () => {
  const input = { ...gaCase, licenseNumber: "12A", backLicenseNumber: "12A" };
  if (checkResultFor(input, "license_format").result !== "review") throw new Error("GA junk format should review");
});

Deno.test("Texas primary eight-digit format passes with high confidence", () => {
  const result = validateInput(txCase, new Date("2024-01-01T00:00:00.000Z"));
  if (checkResult(txCase, "license_format") !== "pass") throw new Error("TX format should pass");
  if (result.confidence !== "high") throw new Error("TX confidence should be high");
});

Deno.test("Texas seven-digit alternate returns info", () => {
  const input = { ...txCase, licenseNumber: "1234567", backLicenseNumber: "1234567" };
  if (checkResultFor(input, "license_format").result !== "info") throw new Error("TX 7-digit should be info");
});

Deno.test("California config-driven format works", () => {
  const input: ValidationInput = { ...txCase, issuingState: "CA", licenseNumber: "D1234567", backLicenseNumber: "D1234567" };
  if (checkResultFor(input, "license_format").result !== "pass") throw new Error("CA format should pass");
  const bad = { ...input, licenseNumber: "X", backLicenseNumber: "X" };
  if (checkResultFor(bad, "license_format").result !== "review") throw new Error("CA junk should review");
});

Deno.test("Florida pre-cutover soundex slice checks run on issued-before dates", () => {
  // FL: [A-Z]\d{12}; soundex(SMITH)=S530; birth 1990-01-15 female:
  // birth_year slice 7-9 = "90"; month_day_sex slice 9-12 = (1-1)*40+15+500 = 515
  const input: ValidationInput = {
    ...txCase,
    issuingState: "FL",
    lastName: "Smith",
    sex: "F",
    licenseNumber: "S53048050515",
    backLicenseNumber: "S53048050515",
    dateOfBirth: "1990-01-15",
    issueDate: "2020-01-15",
    expirationDate: "2026-01-15",
  };
  // Number is 12 chars after letter: S + 53048050515 is 11... pad to match [A-Z]\d{12}
  const padded = { ...input, licenseNumber: "S530480505155", backLicenseNumber: "S530480505155" };
  const result = validateInput(padded, new Date("2024-01-01T00:00:00.000Z"));
  const soundex = result.checks.find((check) => check.id === "state_soundex_last_name");
  if (!soundex) throw new Error("FL soundex check missing");
  if (soundex.result !== "pass") throw new Error(`FL soundex should pass, got ${soundex.result}: ${soundex.detail}`);
});

Deno.test("sex X skips name-code checks rather than failing", () => {
  const input: ValidationInput = { ...txCase, issuingState: "WI", lastName: "Smith", sex: "X", licenseNumber: "S5304805051555", backLicenseNumber: "S5304805051555", dateOfBirth: "1990-01-15" };
  const result = validateInput(input, new Date("2024-01-01T00:00:00.000Z"));
  const soundex = result.checks.find((check) => check.id === "state_soundex_last_name");
  if (soundex && soundex.result !== "skipped") throw new Error(`WI soundex with sex X should skip, got ${soundex.result}`);
});

Deno.test("hyphenated last name normalizes for first-letter check", () => {
  const input: ValidationInput = { ...txCase, issuingState: "MD", lastName: "O'Neil-Smith", licenseNumber: "O123456789012", backLicenseNumber: "O123456789012" };
  const check = checkResultFor(input, "state_first_letter_is_last_name_initial");
  if (check.result !== "pass") throw new Error(`MD initial should pass for O'Neil-Smith, got ${check.result}: ${check.detail}`);
});

Deno.test("Washington post-cutover format enforced by issue date", () => {
  const base: ValidationInput = { ...txCase, issuingState: "WA", licenseNumber: "WDLAB12C345", backLicenseNumber: "WDLAB12C345" };
  const after = { ...base, issueDate: "2019-01-01" };
  if (checkResultFor(after, "license_format").result !== "pass") throw new Error("WA post-cutover format should pass");
  const before = { ...base, issueDate: "2017-01-01" };
  const beforeResult = checkResultFor(before, "format_by_issue_date");
  if (beforeResult.result !== "info") throw new Error(`WA pre-cutover should info, got ${beforeResult.result}`);
});

Deno.test("missing issue date skips gated checks", () => {
  const input: ValidationInput = { ...txCase, issuingState: "WI", lastName: "Smith", sex: "M", licenseNumber: "S5301031512345", backLicenseNumber: "S5301031512345", dateOfBirth: "1990-01-03", issueDate: "" };
  const result = validateInput(input, new Date("2024-01-01T00:00:00.000Z"));
  const gated = result.checks.find((check) => check.id.startsWith("state_") && check.result === "skipped");
  if (!gated) throw new Error("Expected at least one gated skipped check without issue date");
});

import { rules } from "./stateRules/engine.ts";
import { parseAamvaBarcode, compareBarcodeToForm } from "./barcode.ts";

function synthNumber(primary: string): string {
  let out = "";
  const re = /\\d\{(\d+),(\d*)\}|\\d\{(\d+)\}|\\d|\[A-Z\]\{(\d+),(\d*)\}|\[A-Z\]\{(\d+)\}|\[A-Z\]|WDL/g;
  let m: RegExpExecArray | null;
  let digit = 1;
  while ((m = re.exec(primary)) !== null) {
    if (m[0] === "WDL") { out += "WDL"; continue; }
    if (m[0] === "\\d") { out += String(digit++ % 10); continue; }
    if (m[0] === "[A-Z]") { out += "B"; continue; }
    const min = Number(m[1] ?? m[3] ?? m[4] ?? m[6] ?? 0);
    const maxRaw = m[2] !== undefined && m[2] !== "" ? Number(m[2]) : m[5] !== undefined && m[5] !== "" ? Number(m[5]) : min;
    const count = Math.max(maxRaw || min, min, 1);
    for (let i = 0; i < count; i++) out += m[0].startsWith("\\d") ? String(digit++ % 10) : "B";
  }
  return out;
}

Deno.test("every non-IL state accepts a synthetic primary number and reviews a junk one", () => {
  for (const [code, config] of Object.entries(rules)) {
    const sample = synthNumber(config.primary[0]);
    const good = evaluateFormat(code, sample);
    if (!good || good.status !== "pass") throw new Error(`${code}: synthetic primary ${sample} should pass, got ${good?.status}`);
    const bad = evaluateFormat(code, "^^^");
    if (!bad || bad.status !== "review") throw new Error(`${code}: junk should review`);
  }
});

Deno.test("leading zeros survive normalization", () => {
  const outcome = evaluateFormat("AL", "0000123");
  if (!outcome || outcome.status !== "pass") throw new Error("AL 7-digit with leading zeros should pass");
});

Deno.test("barcode parse: valid header with IIN and fields", () => {
  const raw = "@\nANSI 6360150002 DLDAATF\nDAQ12345678\nDCSSMITH\nDACJOHN\nDBB01151990\nDBA01152030\nDBD01152020\nDBC2\nDAJTX";
  const parse = parseAamvaBarcode(raw);
  if (!parse.ok) throw new Error(`parse failed: ${parse.reason}`);
  if (parse.iin !== "636015") throw new Error("IIN mismatch");
  if (parse.fields?.DAQ !== "12345678") throw new Error("DAQ mismatch");
});

Deno.test("barcode cross-check: matching data passes, mismatched data reviews", () => {
  const raw = "@\nANSI 6360150002 DLDAATF\nDAQ12345678\nDCSSMITH\nDACJOHN\nDBB01151990\nDBA01152030\nDBD01152020\nDBC1\nDAJTX";
  const parse = parseAamvaBarcode(raw);
  const base = {
    licenseNumber: "12345678",
    lastName: "Smith",
    firstName: "John",
    sex: "M",
    dateOfBirth: "1990-01-15",
    expirationDate: "2030-01-15",
    issueDate: "2020-01-15",
    issuingState: "TX",
    expectedIin: "636015",
  };
  const good = compareBarcodeToForm(parse, base);
  const numberCheck = good.find((c) => c.id === "barcode_number");
  if (!numberCheck || numberCheck.status !== "pass") throw new Error("matching number should pass");
  const iinCheck = good.find((c) => c.id === "barcode_iin");
  if (!iinCheck || iinCheck.status !== "pass") throw new Error("matching IIN should pass");

  const bad = compareBarcodeToForm(parse, { ...base, licenseNumber: "87654321" });
  const badNumber = bad.find((c) => c.id === "barcode_number");
  if (!badNumber || badNumber.status !== "review") throw new Error("mismatched number should review");
});

Deno.test("unreadable barcode reviews with rescan-needed wording", () => {
  const parse = parseAamvaBarcode("garbage");
  const results = compareBarcodeToForm(parse, {
    licenseNumber: "1", lastName: "a", firstName: "b", sex: "M",
    dateOfBirth: "1990-01-01", expirationDate: "2030-01-01", issueDate: "2020-01-01",
    issuingState: "TX", expectedIin: "636015",
  });
  const read = results.find((c) => c.id === "barcode_read");
  if (!read || read.status !== "review" || !read.detail.includes("Rescan needed")) throw new Error("unreadable barcode should review with rescan wording");
});

Deno.test("IL regression: consistent case still passes and inconsistent still fails identically", () => {
  const pass = validateInput(consistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (pass.status !== "passed") throw new Error("IL consistent case regressed");
  const fail = validateInput(inconsistentCase, new Date("2024-01-01T00:00:00.000Z"));
  if (fail.status !== "failed") throw new Error("IL inconsistent case regressed");
  const ilIds = ["license_format", "first_letter", "name_code", "birth_sex_code", "secretary_of_state", "dd_prefix", "date_logic", "basic_plausibility"];
  for (const id of ilIds) {
    if (checkResult(inconsistentCase, id) !== "fail") throw new Error(`IL ${id} regressed`);
  }
});
