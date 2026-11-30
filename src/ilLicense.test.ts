// Works with Vitest (npm i -D vitest; npx vitest run).
import { describe, it, expect } from "vitest";
import { soundex, expectedBirthCode, checkLicenseNumber } from "./ilLicense";

describe("soundex", () => {
  it.each([
    ["Robert", "R163"],
    ["Rupert", "R163"],
    ["Rubin", "R150"],
    ["Ashcraft", "A261"], // H does not separate duplicate codes
    ["Tymczak", "T522"],
    ["Pfister", "P236"],
    ["Honeyman", "H555"],
    ["O'Brien", "O165"],
    ["Van Der Berg", "V536"],
  ])("%s -> %s", (name, code) => {
    expect(soundex(name)).toBe(code);
  });
});

describe("expectedBirthCode", () => {
  it("male, early January", () => expect(expectedBirthCode("1990-01-05", "M")).toBe("90005"));
  it("female adds 600", () => expect(expectedBirthCode("1990-01-05", "F")).toBe("90605"));
  it("year 2000s, Dec 31 male", () => expect(expectedBirthCode("2001-12-31", "M")).toBe("01372"));
  it("rejects bad dates", () => {
    expect(() => expectedBirthCode("1990-13-05", "M")).toThrow();
    expect(() => expectedBirthCode("05/01/1990", "M")).toThrow();
  });
});

describe("checkLicenseNumber (synthetic data)", () => {
  // Synthetic holder: SMITH, DOB 1990-01-05, M -> S530 + middle digits + 90005
  // Last 5 digits = final digit of group 2 + all of group 3 -> "9" + "0005" = 90005
  it("passes a consistent number", () => {
    const lic = "S530-1239-0005";
    const r = checkLicenseNumber(lic, "Smith", "1990-01-05", "M");
    expect(r.every((c) => c.result === "pass")).toBe(true);
  });
  it("fails a wrong name code", () => {
    const r = checkLicenseNumber("K475-1239-0005", "Smith", "1990-01-05", "M");
    expect(r.find((c) => c.id === "name_code")?.result).toBe("fail");
  });
  it("fails a wrong birth code", () => {
    const r = checkLicenseNumber("S530-1231-5229", "Smith", "1990-01-05", "M");
    expect(r.find((c) => c.id === "birth_code")?.result).toBe("fail");
  });
  it("fails sex mismatch", () => {
    const r = checkLicenseNumber("S530-1239-0005", "Smith", "1990-01-05", "F");
    expect(r.find((c) => c.id === "birth_code")?.result).toBe("fail");
  });
  it("fails bad format", () => {
    expect(checkLicenseNumber("S53012390005", "Smith", "1990-01-05", "M")[0].result).toBe("fail");
  });
});
