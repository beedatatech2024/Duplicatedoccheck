import type { DocTypeDef, FieldDef, FieldResult } from "./types";

/**
 * Search the OCR text for a given field definition.
 * Returns a FieldResult indicating whether the field was found,
 * whether the matched value looks correctly formatted, and a
 * trimmed snippet of the matched text.
 */
export function validateField(field: FieldDef, ocrText: string): FieldResult {
  const text = ocrText.toLowerCase();
  const result: FieldResult = {
    key: field.key,
    label: field.label,
    found: false,
    matchedText: null,
    malformed: false,
  };

  const lines = ocrText.split(/\n/);
  const labelPatterns = (field.labelPatterns ?? []).map((pattern) => new RegExp(pattern, "i"));
  const lineHasLabel = (line: string): boolean => {
    const lower = line.toLowerCase();
    return (
      field.keywords.some((keyword) => lower.includes(keyword.toLowerCase())) ||
      labelPatterns.some((pattern) => pattern.test(line))
    );
  };
  const matchingLines = lines.reduce<string[]>((matches, line, index) => {
    if (lineHasLabel(line)) {
      matches.push(lines.slice(Math.max(0, index - 1), Math.min(lines.length, index + 2)).join(" "));
    }
    return matches;
  }, []);

  const labeledLineIndex = labelPatterns.length
    ? lines.findIndex((line) => labelPatterns.some((pattern) => pattern.test(line)))
    : -1;

  if (labeledLineIndex >= 0) {
    const labelPattern = labelPatterns.find((pattern) => pattern.test(lines[labeledLineIndex]));
    const labelMatch = labelPattern?.exec(lines[labeledLineIndex]);
    const labeledValue = labelMatch
      ? lines[labeledLineIndex].slice(labelMatch.index + labelMatch[0].length).trim()
      : "";
    const valueLines = labeledValue ? [labeledValue] : [];

    if (field.key === "address") {
      for (const line of lines.slice(labeledLineIndex + 1)) {
        if (/^\s*\d+[a-z]?\s+/i.test(line)) break;
        if (line.trim()) valueLines.push(line.trim());
      }
    }

    const cleaned = valueLines.join(" ").replace(/^[\s:.\-|]+/, "").trim();
    if (cleaned) {
      result.found = true;
      result.matchedText = cleaned.slice(0, 80);
      if (field.pattern && field.key !== "address") {
        result.malformed = !new RegExp(field.pattern, "i").test(cleaned);
      }
      return result;
    }
  }

  if (field.pattern) {
    const regex = new RegExp(field.pattern, "i");
    const contextualMatch = matchingLines.join(" ").match(regex);
    const match = contextualMatch ?? (matchingLines.length === 0 ? ocrText.match(regex) : null);
    if (match) {
      result.found = true;
      result.matchedText = match[0].trim();
      return result;
    }
  }

  // If no pattern match (or no pattern), fall back to keyword detection.
  if (field.keywords.length > 0 || labelPatterns.length > 0) {
    const keywordHit = field.keywords.find((kw) => text.includes(kw.toLowerCase()));
    const labeledLine = lines.find((line) => lineHasLabel(line));
    if (keywordHit || labeledLine) {
      for (const line of lines) {
        const lower = line.toLowerCase();
        const keywordMatch = keywordHit && lower.includes(keywordHit.toLowerCase());
        const labelMatch = labelPatterns.find((pattern) => pattern.test(line));
        if (keywordMatch || labelMatch) {
          const labelMatchText = labelMatch?.exec(line)?.[0];
          const after = labelMatchText
            ? line.slice(line.indexOf(labelMatchText) + labelMatchText.length)
            : line.split(new RegExp(keywordHit ?? "", "i"))[1] ?? "";
          const cleaned = after.replace(/^[\s:.\-|]+/, "").trim();
          if (cleaned.length > 0) {
            result.found = true;
            result.matchedText = cleaned.slice(0, 50);
            // If a pattern is defined, check if the extracted value matches it.
            if (field.pattern) {
              try {
                const regex = new RegExp(field.pattern, "i");
                result.malformed = !regex.test(cleaned);
              } catch {
                result.malformed = false;
              }
            }
            return result;
          }
          // Label found but no value extracted.
          result.found = false;
          result.matchedText = null;
          result.malformed = true;
          return result;
        }
      }
    }
  }

  // Neither pattern nor keyword found.
  result.found = false;
  result.matchedText = null;
  result.malformed = false;
  return result;
}

export function validateAllFields(docType: DocTypeDef, ocrText: string): FieldResult[] {
  return docType.fields.map((f) => validateField(f, ocrText));
}

/**
 * Determine overall status from field results.
 * - "complete": all fields found and none malformed
 * - "partial": some fields found (but not all), no key fields missing
 * - "missing": all/most fields missing, or key fields malformed
 */
export function computeStatus(fieldResults: FieldResult[]): "complete" | "partial" | "missing" {
  const foundCount = fieldResults.filter((r) => r.found && !r.malformed).length;
  const totalCount = fieldResults.length;
  const malformedCount = fieldResults.filter((r) => r.malformed).length;

  if (foundCount === totalCount) return "complete";
  if (foundCount === 0 && malformedCount === 0) return "missing";
  if (malformedCount > foundCount) return "missing";
  return "partial";
}
