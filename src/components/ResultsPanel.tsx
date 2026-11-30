import type { DocTypeDef, FieldResult } from "../types";

interface ResultsPanelProps {
  docType: DocTypeDef;
  fieldResults: FieldResult[];
  ocrText: string | null;
  hasFile: boolean;
  isProcessing: boolean;
}

export function ResultsPanel({
  docType,
  fieldResults,
  ocrText,
  hasFile,
  isProcessing,
}: ResultsPanelProps) {
  if (!hasFile && !isProcessing) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-semibold text-slate-800 mb-2">Required Fields</h3>
        <p className="text-sm text-slate-500 mb-4">
          The following fields will be checked for {docType.shortLabel}:
        </p>
        <ul className="space-y-2">
          {docType.fields.map((field) => (
            <li
              key={field.key}
              className="flex items-start gap-3 rounded-lg bg-slate-50 px-3 py-2.5"
            >
              <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                <span className="text-xs font-semibold text-slate-500">
                  {docType.fields.indexOf(field) + 1}
                </span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-slate-700">{field.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{field.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (isProcessing) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="text-sm font-semibold text-slate-800 mb-4">Field Validation</h3>
        <div className="space-y-3">
          {docType.fields.map((field) => (
            <div
              key={field.key}
              className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5 animate-pulse"
            >
              <div className="w-5 h-5 rounded-full bg-slate-200 flex-shrink-0" />
              <div className="flex-1">
                <div className="h-4 w-32 bg-slate-200 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const foundCount = fieldResults.filter((r) => r.found && !r.malformed).length;
  const totalCount = docType.fields.length;

  return (
    <div className="space-y-4">
      {/* Field results */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 animate-fade-in">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-800">Field Validation</h3>
          <span className="text-sm font-medium text-slate-600">
            {foundCount} of {totalCount} fields detected
          </span>
        </div>

        <ul className="space-y-2">
          {fieldResults.map((result) => {
            const fieldDef = docType.fields.find((f) => f.key === result.key);
            if (!fieldDef) return null;

            const isGood = result.found && !result.malformed;
            const isMalformed = result.malformed;
            const isMissing = !result.found && !result.malformed;

            return (
              <li
                key={result.key}
                className={`flex items-start gap-3 rounded-lg px-3 py-3 transition-colors ${
                  isGood
                    ? "bg-emerald-50"
                    : isMalformed
                      ? "bg-red-50"
                      : "bg-slate-50"
                }`}
              >
                <div className="flex-shrink-0 mt-0.5">
                  {isGood ? (
                    <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center">
                      <svg
                        className="w-4 h-4 text-emerald-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2.5}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    </div>
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-red-100 flex items-center justify-center">
                      <svg
                        className="w-4 h-4 text-red-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2.5}
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-800">{result.label}</p>
                    {isGood && (
                      <span className="text-xs font-medium text-emerald-600">Found</span>
                    )}
                    {isMalformed && (
                      <span className="text-xs font-medium text-red-600">Malformed</span>
                    )}
                    {isMissing && (
                      <span className="text-xs font-medium text-slate-500">Not found</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{fieldDef.description}</p>
                  {isGood && result.matchedText && (
                    <p className="text-xs text-emerald-700 mt-1 font-mono bg-emerald-100/60 px-2 py-1 rounded">
                      {result.matchedText}
                    </p>
                  )}
                  {isMalformed && (
                    <p className="text-xs text-red-600 mt-1">
                      Field label detected but value format does not match expected pattern.
                    </p>
                  )}
                  {isMissing && (
                    <p className="text-xs text-slate-400 mt-1">
                      This field was not detected in the document.
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Raw OCR text (collapsible) */}
      {ocrText && (
        <details className="rounded-xl border border-slate-200 bg-white">
          <summary className="px-6 py-4 cursor-pointer text-sm font-semibold text-slate-800 select-none">
            View extracted OCR text
          </summary>
          <div className="px-6 pb-4">
            <pre className="text-xs text-slate-600 bg-slate-50 rounded-lg p-4 max-h-64 overflow-auto whitespace-pre-wrap font-mono">
              {ocrText}
            </pre>
          </div>
        </details>
      )}
    </div>
  );
}
