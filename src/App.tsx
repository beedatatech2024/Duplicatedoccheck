import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent as ReactMouseEvent } from "react";
import { validateId, stateNames, type CheckGroup, type CheckResult, type UsState, type ValidationForm, type ValidationResponse } from "./validationApi";
import { licenseFormatFor } from "./licenseFormats";
import { downloadValidationPdf } from "./pdfReport";

const initialForm: ValidationForm = {
  issuingState: "IL",
  verificationScope: "both",
  lastName: "",
  firstName: "",
  licenseNumber: "",
  dateOfBirth: "",
  sex: "M",
  issueDate: "",
  expirationDate: "",
  documentDiscriminator: "",
  secretaryOfState: "",
  licenseClass: "",
  frontEndorsements: "",
  frontRestrictions: "",
  limitedTerm: false,
  realId: false,
  heightInches: "",
  weightPounds: "",
  backLicenseNumber: "",
  backFormSeriesCode: "",
  backRevDate: "",
  backDateOfBirth: "",
  backClassDescription: "",
  backEndorsements: "",
  backRestrictions: "",
};

const textInputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100";
const labelClass = "mb-1.5 block text-sm font-medium text-slate-800";
type TextField = Exclude<keyof ValidationForm, "sex" | "limitedTerm" | "realId" | "issuingState" | "verificationScope">;

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  type?: "text" | "date";
  placeholder?: string;
  required?: boolean;
  mono?: boolean;
  helper?: string;
  disabled?: boolean;
}

function TextField({ id, label, value, onChange, type = "text", placeholder, required = false, mono = false, helper, disabled = false }: TextFieldProps) {
  return (
    <div>
      <label className={labelClass} htmlFor={id}>{label}{required && <span className="text-red-600"> *</span>}</label>
      <input id={id} type={type} value={value} onChange={onChange} className={`${textInputClass} ${mono ? "font-mono" : ""} ${disabled ? "cursor-not-allowed bg-slate-100 text-slate-400" : ""}`} placeholder={placeholder} autoComplete="off" required={required} disabled={disabled} />
      {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
    </div>
  );
}

function maskLicenseNumber(value: string): string {
  const compact = value.replace(/-/g, "");
  if (compact.length <= 5) return compact;
  return `${compact[0]}••••${compact.slice(-4)}`;
}

function maskDate(value: string): string {
  const year = value.match(/(\d{4})$/)?.[1];
  return year ? `••/••/${year}` : "••/••/••••";
}

function StatusIcon({ result }: { result: CheckResult }) {
  if (result === "pass") return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">✓</span>;
  if (result === "fail") return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-100 text-red-700">×</span>;
  if (result === "info") return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-blue-700">i</span>;
  return <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-amber-700">!</span>;
}

const groupTitles: Record<CheckGroup, string> = {
  front: "Front checks",
  front_back: "Front vs. back checks",
};

function ResultPanel({ result, form }: { result: ValidationResponse; form: ValidationForm }) {
  const status = result.status === "passed"
    ? { title: "Consistent", tone: "border-emerald-200 bg-emerald-50 text-emerald-950", icon: "✓" }
    : { title: "Needs manual review", tone: "border-amber-200 bg-amber-50 text-amber-950", icon: "!" };

  return (
    <section className="space-y-4" aria-live="polite">
      <div className={`rounded-2xl border p-5 ${status.tone}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/80 text-xl font-semibold">{status.icon}</span>
            <div>
              <h2 className="text-lg font-semibold">{status.title}</h2>
              <p className="mt-1 text-sm leading-6 opacity-90">This is a screening aid, not proof of authenticity.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => downloadValidationPdf(form, result)}
            className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-400 hover:text-blue-700"
          >
            Download PDF
          </button>
        </div>
        <p className="mt-3 inline-flex rounded-lg border border-white/60 bg-white/60 px-3 py-1.5 text-xs font-semibold">{stateNames[form.issuingState]} · Source confidence: {result.confidence === "high" ? "High" : result.confidence === "medium" ? "Medium" : result.confidence === "low" ? "Low — treat mismatches as needing extra review" : "Illinois-specific rules"}</p>
        <p className="mt-3 text-sm font-medium leading-6">These checks test data consistency only. They do not confirm the licence was issued by the state.</p>
        <p className="mt-2 text-xs leading-5 opacity-80">This result is never a rejection on its own. A named reviewer must record the decision and reason.</p>
        {result.status === "passed" && (
          <p className="mt-4 border-t border-emerald-200 pt-4 text-sm font-medium leading-6">
            The submitted card data is consistent for the selected verification mode. This does not prove the card is authentic. Verify with an ID scanner and an authoritative source (e.g. the state motor-vehicle agency or an ID verification service).
          </p>
        )}
        {form.issuingState === "TX" && (
          <p className="mt-4 border-t border-amber-200 pt-4 text-sm font-medium leading-6">
            Texas note: the star, director, and expiry rules add printed-field confidence.
          </p>
        )}

      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Submitted values</h2>
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {form.licenseNumber && <p className="rounded-lg bg-slate-50 px-3 py-2"><span className="text-slate-500">Front license:</span> <span className="font-mono font-semibold">{maskLicenseNumber(form.licenseNumber)}</span></p>}
          {form.dateOfBirth && <p className="rounded-lg bg-slate-50 px-3 py-2"><span className="text-slate-500">Front DOB:</span> <span className="font-mono font-semibold">{maskDate(form.dateOfBirth)}</span></p>}
          {form.backLicenseNumber && <p className="rounded-lg bg-slate-50 px-3 py-2"><span className="text-slate-500">Back license:</span> <span className="font-mono font-semibold">{maskLicenseNumber(form.backLicenseNumber)}</span></p>}
          {form.backDateOfBirth && <p className="rounded-lg bg-slate-50 px-3 py-2"><span className="text-slate-500">Back DOB:</span> <span className="font-mono font-semibold">{maskDate(form.backDateOfBirth)}</span></p>}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Consistency checks</h2>
          <p className="mt-1 text-sm text-slate-500">Every rule is grouped by the data it compares.</p>
        </div>
        <div className="space-y-5 p-4">
          {(Object.keys(groupTitles) as CheckGroup[]).filter((group) => result.checks.some((check) => check.group === group)).map((group) => {
            const groupChecks = result.checks.filter((check) => check.group === group);
            return (
              <section key={group}>
                <h3 className="mb-2 px-1 text-sm font-semibold text-slate-800">{groupTitles[group]}</h3>
                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
                  {groupChecks.map((check) => (
                    <div key={check.id} className={`grid gap-3 px-4 py-4 sm:grid-cols-[auto_175px_1fr] sm:items-start ${check.result === "fail" || check.result === "review" ? "bg-amber-50" : "bg-white"}`}>
                      <StatusIcon result={check.result} />
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        {check.name}
                        {check.heuristic && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">Heuristic</span>}
                      </div>
                      <div>
                        <p className={`text-xs font-semibold uppercase tracking-wide ${check.result === "pass" ? "text-emerald-700" : check.result === "fail" ? "text-red-700" : check.result === "info" ? "text-blue-700" : "text-amber-700"}`}>
                          {check.result === "pass" ? "Pass" : check.result === "fail" ? "Fail" : check.result === "review" ? "Review" : check.result === "info" ? "Info" : "Skipped"}
                        </p>
                        <p className="mt-1 text-sm leading-6 text-slate-600">{check.detail}</p>
                        {check.expected !== undefined && check.found !== undefined && (
                          <p className="mt-1 text-xs font-mono text-slate-500">Expected: {check.expected} · Found: {check.found}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </section>
  );
}


export default function App() {
  const [form, setForm] = useState<ValidationForm>(initialForm);
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scope = form.verificationScope;
  const frontActive = scope !== "back";
  const backActive = scope !== "front";

  const updateText = (field: TextField, value: string): void => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const response = await validateId(form);
      setResult(response);
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The validation service could not process this request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = (): void => {
    setForm(initialForm);
    setResult(null);
    setSubmitted(false);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-xl font-bold text-white">ID</div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">ID Consistency Checker</h1>
              <p className="text-sm text-slate-500">Driver's license front and back screening aid (all 50 states + DC)</p>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            No data stored
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:px-8">
        <section>
          <div className="mb-5">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">Two-sided card review</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Enter the printed license fields</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">The secure service compares the printed values from the front and back. Enter only what is printed on the card.</p>
            <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Verification mode">
              {([["front", "Front only"], ["back", "Back only"], ["both", "Front + back"]] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => { setForm((current) => ({ ...current, verificationScope: mode })); setResult(null); setSubmitted(false); setError(null); }}
                  className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${scope === mode ? "border-blue-700 bg-blue-700 text-white shadow-sm" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 border-b border-slate-200 pb-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Section 1</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-950">Front of card</h2>
                <p className="mt-1 text-sm text-slate-500">{frontActive ? "Enter the values printed on the front." : "Not used in back-only mode."}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="issuingState">Issuing state</label>
                  <select
                    id="issuingState"
                    value={form.issuingState}
                    onChange={(event) => { setForm((current) => ({ ...current, issuingState: event.target.value as UsState })); setResult(null); setSubmitted(false); setError(null); }}
                    className={textInputClass}
                    required
                  >
                    {(Object.keys(stateNames) as UsState[]).map((code) => (
                      <option key={code} value={code}>{stateNames[code]} ({code})</option>
                    ))}
                  </select>
                  {form.issuingState === "TX" && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                      Texas began issuing redesigned cards on August 18, 2025. Layouts may differ (e.g. vertical cards for under 21). Field labels on the front may not match older cards.
                    </p>
                  )}
                </div>
                <TextField id="lastName" label="Last name" value={submitted ? form.lastName : form.lastName} onChange={(event) => updateText("lastName", event.target.value)} required={frontActive} disabled={!frontActive} helper="Line 1 on the card" />
                <TextField id="firstName" label="First name" value={form.firstName} onChange={(event) => updateText("firstName", event.target.value)} required={frontActive} disabled={!frontActive} helper="Line 2 on the card" />
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="licenseNumber">License number {frontActive && <span className="text-red-600"> *</span>}</label>
                  {submitted ? <div className={`${textInputClass} bg-slate-50 font-mono`}>{maskLicenseNumber(form.licenseNumber)}</div> : (() => {
                    const format = licenseFormatFor(form.issuingState);
                    return (
                      <>
                        <input
                          id="licenseNumber"
                          value={form.licenseNumber}
                          onChange={(event) => updateText("licenseNumber", event.target.value.toUpperCase().replace(/\s/g, ""))}
                          className={`${textInputClass} font-mono`}
                          placeholder={format.placeholder}
                          maxLength={format.maxLength}
                          autoComplete="off"
                          required={frontActive}
                          disabled={!frontActive}
                          pattern={format.pattern ? format.pattern : undefined}
                          title={`Expected format: ${format.hint}`}
                        />
                        <p className="mt-1 text-xs text-slate-500">Format: {format.hint}</p>
                      </>
                    );
                  })()}
                </div>
                <div>
                  <label className={labelClass} htmlFor="dateOfBirth">Date of birth {frontActive && <span className="text-red-600"> *</span>}</label>
                  {submitted ? <div className={`${textInputClass} bg-slate-50 font-mono`}>{maskDate(form.dateOfBirth)}</div> : <input id="dateOfBirth" type="date" value={form.dateOfBirth} onChange={(event) => updateText("dateOfBirth", event.target.value)} className={textInputClass} required={frontActive} disabled={!frontActive} />}
                </div>
                <div>
                  <label className={labelClass} htmlFor="sex">Sex {frontActive && <span className="text-red-600"> *</span>}</label>
                  <select id="sex" value={form.sex} onChange={(event) => setForm((current) => ({ ...current, sex: event.target.value as ValidationForm["sex"] }))} className={textInputClass} disabled={!frontActive}>
                    <option value="M">M</option><option value="F">F</option><option value="X">X</option>
                  </select>
                </div>
                <TextField id="issueDate" label="Issue date" type="date" value={form.issueDate} onChange={(event) => updateText("issueDate", event.target.value)} required={frontActive} disabled={!frontActive} />
                <TextField id="expirationDate" label="Expiration date" type="date" value={form.expirationDate} onChange={(event) => updateText("expirationDate", event.target.value)} required={frontActive} disabled={!frontActive} />
                {form.issuingState === "IL" && (
                  <TextField id="documentDiscriminator" label="Document discriminator (DD)" value={form.documentDiscriminator} onChange={(event) => updateText("documentDiscriminator", event.target.value.toUpperCase())} required={frontActive} disabled={!frontActive} mono />
                )}
                {form.issuingState === "IL" && (
                  <TextField id="secretaryOfState" label="Secretary of State name" value={form.secretaryOfState} onChange={(event) => updateText("secretaryOfState", event.target.value)} placeholder="Jesse White" required={frontActive} disabled={!frontActive} />
                )}
                <TextField id="licenseClass" label="License class" value={form.licenseClass} onChange={(event) => updateText("licenseClass", event.target.value.toUpperCase())} placeholder="D" required={frontActive} disabled={!frontActive} />
                <TextField id="frontEndorsements" label="Front endorsements" value={form.frontEndorsements} onChange={(event) => updateText("frontEndorsements", event.target.value)} placeholder="NONE" required={frontActive} disabled={!frontActive} />
                <TextField id="frontRestrictions" label="Front restrictions" value={form.frontRestrictions} onChange={(event) => updateText("frontRestrictions", event.target.value)} placeholder="NONE" required={frontActive} disabled={!frontActive} />
              </div>
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start gap-3">
                  <input id="limitedTerm" type="checkbox" checked={form.limitedTerm} onChange={(event) => setForm((current) => ({ ...current, limitedTerm: event.target.checked }))} className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600" />
                  <div><label htmlFor="limitedTerm" className="text-sm font-semibold text-slate-800">Limited Term card</label><p className="mt-1 text-xs leading-5 text-slate-500">This changes the birthday expiration warning.</p></div>
                </div>
                {form.issuingState === "GA" && (
                  <div className="mt-4 flex items-start gap-3">
                    <input id="realId" type="checkbox" checked={form.realId} onChange={(event) => setForm((current) => ({ ...current, realId: event.target.checked }))} className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600" />
                    <div><label htmlFor="realId" className="text-sm font-semibold text-slate-800">REAL ID star (compliant card)</label><p className="mt-1 text-xs leading-5 text-slate-500">Tick this if the front shows the REAL ID star marking.</p></div>
                  </div>
                )}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <TextField id="heightInches" label="Height in inches (optional)" value={form.heightInches} onChange={(event) => updateText("heightInches", event.target.value)} placeholder="68" />
                  <TextField id="weightPounds" label="Weight in pounds (optional)" value={form.weightPounds} onChange={(event) => updateText("weightPounds", event.target.value)} placeholder="170" />
                </div>
              </div>
            </section>

            <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${backActive ? "" : "opacity-70"}`}>
              <div className="mb-5 border-b border-slate-200 pb-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Section 2</p>
                <h2 className="mt-1 text-lg font-semibold text-slate-950">Back of card</h2>
                <p className="mt-1 text-sm text-slate-500">{backActive ? "Enter the printed values from the reverse side." : "Not used in front-only mode."}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="backLicenseNumber" label="Printed license number" value={form.backLicenseNumber} onChange={(event) => updateText("backLicenseNumber", event.target.value.toUpperCase())} placeholder={licenseFormatFor(form.issuingState).placeholder} required={backActive} disabled={!backActive} mono helper={form.issuingState === "IL" ? "Enter without dashes" : `Format: ${licenseFormatFor(form.issuingState).hint}`} />
                <TextField id="backFormSeriesCode" label="Form/series code" value={form.backFormSeriesCode} onChange={(event) => updateText("backFormSeriesCode", event.target.value.toUpperCase())} placeholder={form.issuingState === "IL" ? "ILSORL01" : "As printed (optional)"} required={backActive} disabled={!backActive} mono />
                <TextField id="backRevDate" label="Rev. date" value={form.backRevDate} onChange={(event) => updateText("backRevDate", event.target.value)} placeholder="MM/DD/YYYY" required={backActive} disabled={!backActive} />
                <TextField id="backDateOfBirth" label="Printed date of birth" value={submitted ? maskDate(form.backDateOfBirth) : form.backDateOfBirth} onChange={(event) => updateText("backDateOfBirth", event.target.value)} placeholder="MM/DD/YYYY" required={backActive} disabled={!backActive} mono />
                <div className="sm:col-span-2"><TextField id="backClassDescription" label="Class description" value={form.backClassDescription} onChange={(event) => updateText("backClassDescription", event.target.value)} placeholder={form.issuingState === "IL" ? "Single Veh GVWR 16000 or Less Except Cycles" : "As printed on the back (optional)"} required={backActive} disabled={!backActive} /></div>
                <TextField id="backEndorsements" label="Endorsements" value={form.backEndorsements} onChange={(event) => updateText("backEndorsements", event.target.value)} placeholder="NONE" required={backActive} disabled={!backActive} />
                <TextField id="backRestrictions" label="Restrictions" value={form.backRestrictions} onChange={(event) => updateText("backRestrictions", event.target.value)} placeholder="NONE" required={backActive} disabled={!backActive} />
              </div>
            </section>

            {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={handleClear} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Clear all</button>
              <button type="submit" disabled={isSubmitting} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? "Checking…" : scope === "front" ? "Check front" : scope === "back" ? "Check back" : "Check consistency"}</button>
            </div>
          </form>
        </section>

        <section>
          {!result && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center lg:mt-[4.6rem]"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-2xl text-blue-700">✓</div><h2 className="mt-4 text-lg font-semibold text-slate-900">Your results will appear here</h2><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Submit the card details to see the consistency checks for the selected verification mode.</p></div>}
          {result && <ResultPanel result={result} form={form} />}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-4 py-5 text-center text-xs leading-5 text-slate-500 sm:px-6 lg:px-8">Use only with the card holder’s knowledge. Follow applicable law (for example, I-9 rules prohibit demanding specific documents).</div></footer>
    </div>
  );
}
