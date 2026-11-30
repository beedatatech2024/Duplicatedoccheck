import { describe, it, expect } from "vitest";
import { licenseFormatFor } from "./licenseFormats";
import { stateNames } from "./validationApi";

const states = Object.keys(stateNames) as Array<keyof typeof stateNames>;

describe("licenseFormatFor", () => {
  it("covers all 50 states plus DC", () => {
    for (const state of states) {
      const info = licenseFormatFor(state);
      if (state === "IL") continue;
      expect(info.placeholder, `${state} placeholder`).not.toBe("");
      expect(info.hint, `${state} hint`).not.toBe("");
      expect(info.maxLength, `${state} maxLength`).toBeGreaterThan(0);
      expect(info.pattern, `${state} pattern`).toBeDefined();
    }
  });

  it("keeps the Illinois format unchanged", () => {
    const info = licenseFormatFor("IL");
    expect(info.placeholder).toBe("A123-4567-8901");
    expect(info.pattern).toBe("[A-Z]\\d{3}-\\d{4}-\\d{4}");
    expect(info.maxLength).toBe(14);
  });

  it("accepts sample numbers matching each state's own pattern and rejects obvious mismatches", () => {
    for (const state of states) {
      if (state === "IL") continue;
      const info = licenseFormatFor(state)!;
      const regex = new RegExp(`^${info.pattern}$`);
      expect(regex.test(info.placeholder), `${state} placeholder should satisfy its own pattern`).toBe(true);
      expect(regex.test("!!!"), `${state} pattern should reject junk`).toBe(false);
    }
  });
});
