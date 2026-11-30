import type { UsState } from "./validationApi";
import { rulesV1 } from "../supabase/functions/validate-id/stateRules/rules.v1.ts";

interface RawStateRule {
  name: string;
  confidence: "high" | "medium" | "low";
  primary: string[];
  alternate: string[];
}

const typedRules = rulesV1 as unknown as Record<string, RawStateRule>;

export interface LicenseFormatInfo {
  placeholder: string;
  hint: string;
  maxLength: number;
  /** Full-string pattern for all accepted formats; used for live front-end validation. */
  pattern?: string;
}

function expandPatternLength(pattern: string): number {
  let length = 0;
  const tokenRegex = /\\d\{(\d+),(\d*)\}|\\d\{(\d+)\}|\\d|\[A-Z\]\{(\d+),(\d*)\}|\[A-Z\]\{(\d+)\}|\[A-Z\]|WDL|\*\+|\*|\+/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(pattern)) !== null) {
    if (match[0] === "WDL") { length += 3; continue; }
    if (match[0] === "\\d" || match[0] === "[A-Z]") { length += 1; continue; }
    if (match[0] === "*" || match[0] === "+" || match[0] === "*+") { length += 6; continue; }
    const min = Number(match[1] ?? match[3] ?? match[4] ?? match[6] ?? 0);
    const max = match[2] !== undefined && match[2] !== "" ? Number(match[2]) : match[5] !== undefined && match[5] !== "" ? Number(match[5]) : min;
    length += max > 0 ? max : min;
  }
  return length;
}

function placeholderFromPattern(pattern: string): string {
  let out = "";
  let digitCounter = 0;
  const tokenRegex = /\\d\{(\d+),(\d*)\}|\\d\{(\d+)\}|\\d|\[A-Z\]\{(\d+),(\d*)\}|\[A-Z\]\{(\d+)\}|\[A-Z\]|WDL|\*\+|\*|\+/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(pattern)) !== null) {
    if (match[0] === "WDL") { out += "WDL"; continue; }
    if (match[0] === "*" || match[0] === "+" || match[0] === "*+") { out += "A1B2C"; break; }
    const isDigit = match[0].startsWith("\\d");
    const min = Number(match[1] ?? match[3] ?? match[4] ?? match[6] ?? 0);
    const maxRaw = match[2] !== undefined && match[2] !== "" ? Number(match[2]) : match[5] !== undefined && match[5] !== "" ? Number(match[5]) : min;
    const count = Math.min(maxRaw || min || 1, 14);
    for (let i = 0; i < count; i++) {
      out += isDigit ? String(digitCounter % 10) : "A";
      if (isDigit) digitCounter = (digitCounter + 1) % 10;
    }
  }
  return out;
}

function humanizePattern(pattern: string): string {
  const expanded = pattern
    .replace(/\[A-Z\]\{(\d+)\}\\d\{(\d+)\}\[A-Z\]/g, "$1 letters + $2 digits + 1 letter")
    .replace(/\[A-Z\]\{(\d+)\}\\d\{(\d+)\}/g, "$1 letters + $2 digits")
    .replace(/\[A-Z\]\\d\{(\d+),(\d+)\}/g, "1 letter + $1-$2 digits")
    .replace(/\[A-Z\]\\d\{(\d+)\}/g, "1 letter + $1 digits")
    .replace(/\[A-Z\]\{(\d+),(\d+)\}/g, "$1-$2 letters")
    .replace(/\\d\{(\d+),(\d+)\}/g, "$1-$2 digits")
    .replace(/\\d\{(\d+)\}/g, "$1 digits")
    .replace(/\\d/g, "digit")
    .replace(/\[A-Z\]/g, "letter")
    .replace(/WDL\[A-Z0-9\]\{9\}/g, "WDL + 9 letters/digits");
  return expanded === pattern ? pattern : expanded;
}

// Illinois is handled separately: its format is fixed and unchanged.
export function licenseFormatFor(state: UsState): LicenseFormatInfo {
  if (state === "IL") {
    return { placeholder: "A123-4567-8901", hint: "one letter, then 3-4-4 digits", maxLength: 14, pattern: "[A-Z]\\d{3}-\\d{4}-\\d{4}" };
  }
  const rule = typedRules[state];
  if (!rule) return { placeholder: "", hint: "", maxLength: 20 };
  const primary = rule.primary[0] ?? "";
  const waStyle = state === "WA";
  return {
    placeholder: waStyle ? "WDLAB12C345D" : placeholderFromPattern(primary),
    hint: rule.primary.map(humanizePattern).join(", or "),
    maxLength: waStyle ? 12 : Math.max(...rule.primary.map(expandPatternLength), 1),
    pattern: [...rule.primary, ...rule.alternate].join("|"),
  };
}
