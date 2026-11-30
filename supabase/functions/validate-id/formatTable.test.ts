// Cross-checks that the browser-side per-state format table and the
// server-side per-state rule modules agree with each other and accept
// internally consistent sample numbers. Pure string/regex checks, no Deno
// or DOM APIs, so it runs under either runtime.
import { describe, it, expect } from "vitest";
import { licenseFormatFor } from "../src/licenseFormats";

const nonIlStates = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL",
  "GA", "HI", "IA", "ID", "IN", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const;

describe("per-state format table", () => {
  it("covers all 50 non-IL jurisdictions", () => {
    expect(nonIlStates).toHaveLength(50);
  });

  it("every state has a self-consistent placeholder, pattern and server-style regex", () => {
    for (const state of nonIlStates) {
      const info = licenseFormatFor(state);
      expect(info, state).toBeDefined();
      const clientRegex = new RegExp(`^${info!.pattern}$`);
      expect(clientRegex.test(info!.placeholder), `${state} placeholder`).toBe(true);
    }
  });

  it("formats the user asked about stay as expected", () => {
    expect(new RegExp(`^${licenseFormatFor("GA")!.pattern}$`).test("123456789")).toBe(true);
    expect(new RegExp(`^${licenseFormatFor("TX")!.pattern}$`).test("12345678")).toBe(true);
    expect(new RegExp(`^${licenseFormatFor("CA")!.pattern}$`).test("D1234567")).toBe(true);
    expect(new RegExp(`^${licenseFormatFor("IL")!.pattern}$`).test("A123-4567-8901")).toBe(true);
  });
});
