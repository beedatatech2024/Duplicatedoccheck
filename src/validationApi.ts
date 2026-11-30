export type CheckResult = "pass" | "fail" | "skipped" | "review" | "info";
export type ValidationStatus = "passed" | "failed" | "review";
export type CheckGroup = "front" | "front_back";

export type UsState =
  | "AL" | "AK" | "AZ" | "AR" | "CA" | "CO" | "CT" | "DE" | "DC" | "FL"
  | "GA" | "HI" | "IA" | "ID" | "IL" | "IN" | "KS" | "KY" | "LA" | "ME"
  | "MD" | "MA" | "MI" | "MN" | "MS" | "MO" | "MT" | "NE" | "NV" | "NH"
  | "NJ" | "NM" | "NY" | "NC" | "ND" | "OH" | "OK" | "OR" | "PA" | "RI"
  | "SC" | "SD" | "TN" | "TX" | "UT" | "VT" | "VA" | "WA" | "WV" | "WI"
  | "WY";

export const stateNames: Record<UsState, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida",
  GA: "Georgia", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine",
  MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi",
  MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
  OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin",
  WY: "Wyoming",
};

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
  status: ValidationStatus;
  checks: ValidationCheck[];
  coverage?: "high" | "medium" | "low";
  confidence?: "high" | "medium" | "low";
}

export interface ValidationForm {
  issuingState: UsState;
  verificationScope: "front" | "back" | "both";
  lastName: string;
  firstName: string;
  licenseNumber: string;
  dateOfBirth: string;
  sex: "M" | "F" | "X";
  expirationDate: string;
  documentDiscriminator: string;
  secretaryOfState: string;
  licenseClass: string;
  frontEndorsements: string;
  frontRestrictions: string;
  limitedTerm: boolean;
  realId: boolean;
  issueDate: string;
  heightInches: string;
  weightPounds: string;
  backLicenseNumber: string;
  backFormSeriesCode: string;
  backRevDate: string;
  backDateOfBirth: string;
  backClassDescription: string;
  backEndorsements: string;
  backRestrictions: string;
}

function isValidationResponse(value: unknown): value is ValidationResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { status?: unknown; checks?: unknown };
  if (!( ["passed", "failed", "review"] as unknown[]).includes(candidate.status)) return false;
  if (!Array.isArray(candidate.checks)) return false;
  const coverage = (candidate as { coverage?: unknown }).coverage;
  const confidence = (candidate as { confidence?: unknown }).confidence;
  const coverageOk = (coverage === undefined || (['high', 'medium', 'low'] as unknown[]).includes(coverage))
    && (confidence === undefined || (['high', 'medium', 'low'] as unknown[]).includes(confidence));
  if (!coverageOk) return false;
  return candidate.checks.every((check: unknown) => {
    if (!check || typeof check !== "object") return false;
    const item = check as Record<string, unknown>;
    return typeof item.id === "string"
      && typeof item.name === "string"
      && typeof item.detail === "string"
      && (["pass", "fail", "skipped", "review"] as unknown[]).includes(item.result)
      && (["front", "front_back"] as unknown[]).includes(item.group);
  });
}

export async function validateId(form: ValidationForm): Promise<ValidationResponse> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error("The validation service is not configured.");

  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/validate-id`, {
      method: "POST",
      credentials: "omit",
      headers: {
        Authorization: `Bearer ${anonKey}`,
        Apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(form),
    });
  } catch {
    throw new Error("The validation service could not be reached. Please refresh the page and try again.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : "The validation service could not process this request.";
    throw new Error(message);
  }
  if (!isValidationResponse(body)) throw new Error("The validation service returned an invalid result.");
  return body;
}
