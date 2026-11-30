import type { DocState } from "../types";

interface ReadinessIndicatorProps {
  docStates: DocState[];
}

export function ReadinessIndicator({ docStates }: ReadinessIndicatorProps) {
  const uploaded = docStates.filter((d) => d.status !== "not_uploaded" && d.status !== "processing");
  const notUploaded = docStates.filter((d) => d.status === "not_uploaded");
  const processing = docStates.filter((d) => d.status === "processing");
  const incomplete = uploaded.filter((d) => d.status !== "complete");

  const allReady =
    uploaded.length === docStates.length && incomplete.length === 0 && processing.length === 0;

  const someReady =
    uploaded.length > 0 && incomplete.length === 0 && processing.length === 0 && notUploaded.length > 0;

  if (processing.length > 0) {
    return (
      <div className="rounded-xl border-2 border-blue-200 bg-blue-50 px-5 py-4 animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
            <svg
              className="w-5 h-5 text-blue-600 animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-blue-900">
              Processing documents
            </p>
            <p className="text-sm text-blue-700 mt-0.5">
              Running OCR on {processing.map((d) => d.docType.shortLabel).join(", ")} — please wait.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (allReady) {
    return (
      <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50 px-5 py-4 animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
            <svg
              className="w-5 h-5 text-emerald-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-emerald-900">All documents ready</p>
            <p className="text-sm text-emerald-700 mt-0.5">
              All documents meet minimum field requirements.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (someReady) {
    return (
      <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50 px-5 py-4 animate-fade-in">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
            <svg
              className="w-5 h-5 text-emerald-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-emerald-900">
              Uploaded documents meet requirements
            </p>
            <p className="text-sm text-emerald-700 mt-0.5">
              {incomplete.length === 0 && "All uploaded documents pass field checks. "}
              Still need: {notUploaded.map((d) => d.docType.shortLabel).join(", ")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // There are issues — list them.
  const issues: string[] = [];
  notUploaded.forEach((d) => {
    issues.push(`${d.docType.shortLabel}: not uploaded yet`);
  });
  incomplete.forEach((d) => {
    const missingFields = d.fieldResults
      .filter((r) => !r.found || r.malformed)
      .map((r) => r.label);
    if (d.status === "missing") {
      issues.push(`${d.docType.shortLabel}: key fields missing — ${missingFields.join(", ")}`);
    } else {
      issues.push(`${d.docType.shortLabel}: ${missingFields.length} field(s) need attention — ${missingFields.join(", ")}`);
    }
  });

  return (
    <div className="rounded-xl border-2 border-amber-200 bg-amber-50 px-5 py-4 animate-fade-in">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
          <svg
            className="w-5 h-5 text-amber-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold text-amber-900">
            Some documents still need attention
          </p>
          <ul className="mt-2 space-y-1">
            {issues.map((issue, i) => (
              <li key={i} className="text-sm text-amber-800 flex items-start gap-2">
                <span className="text-amber-500 mt-0.5">•</span>
                <span>{issue}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
