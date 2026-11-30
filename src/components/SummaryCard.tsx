import type { DocState } from "../types";

interface SummaryCardProps {
  docState: DocState;
  onClick: () => void;
  isSelected: boolean;
}

const STATUS_CONFIG = {
  not_uploaded: {
    label: "Not Uploaded",
    bg: "bg-slate-100",
    text: "text-slate-600",
    border: "border-slate-300",
    dot: "bg-slate-400",
  },
  processing: {
    label: "Processing",
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-300",
    dot: "bg-blue-500",
  },
  complete: {
    label: "Complete",
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-300",
    dot: "bg-emerald-500",
  },
  partial: {
    label: "Partial",
    bg: "bg-amber-50",
    text: "text-amber-700",
    border: "border-amber-300",
    dot: "bg-amber-500",
  },
  missing: {
    label: "Missing Key Fields",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-300",
    dot: "bg-red-500",
  },
} as const;

export function SummaryCard({ docState, onClick, isSelected }: SummaryCardProps) {
  const { docType, status, fieldResults, fileName } = docState;
  const config = STATUS_CONFIG[status];
  const totalFields = docType.fields.length;
  const foundFields = fieldResults.filter((r) => r.found && !r.malformed).length;

  return (
    <button
      onClick={onClick}
      className={`text-left rounded-xl border-2 p-5 transition-all duration-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
        isSelected
          ? "border-blue-500 shadow-md ring-2 ring-blue-500 ring-offset-2"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-slate-800 truncate">
            {docType.shortLabel}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 truncate">{docType.description}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${config.bg} ${config.text} ${config.border} border whitespace-nowrap ml-2`}
        >
          <span className={`w-2 h-2 rounded-full ${config.dot}`} />
          {config.label}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-slate-500">Completeness</span>
          <span className="text-sm font-semibold text-slate-700">
            {status === "not_uploaded" || status === "processing"
              ? "—"
              : `${foundFields} of ${totalFields} fields detected`}
          </span>
        </div>

        {status !== "not_uploaded" && status !== "processing" && (
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className={`h-2 rounded-full transition-all duration-500 ${
                status === "complete"
                  ? "bg-emerald-500"
                  : status === "partial"
                    ? "bg-amber-500"
                    : "bg-red-500"
              }`}
              style={{ width: `${(foundFields / totalFields) * 100}%` }}
            />
          </div>
        )}

        {fileName && (
          <div className="flex items-center gap-1.5 pt-1">
            <svg
              className="w-3.5 h-3.5 text-slate-400 flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span className="text-xs text-slate-500 truncate">{fileName}</span>
          </div>
        )}

        {status === "processing" && (
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className="h-2 rounded-full bg-blue-500 transition-all duration-300"
              style={{ width: `${docState.ocrProgress}%` }}
            />
          </div>
        )}
      </div>
    </button>
  );
}
