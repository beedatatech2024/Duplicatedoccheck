import type { DocState, DocTypeId } from "../types";

interface SidebarProps {
  docStates: Record<DocTypeId, DocState>;
  docOrder: DocTypeId[];
  selectedId: DocTypeId;
  onSelect: (id: DocTypeId) => void;
}

const STATUS_DOT: Record<string, string> = {
  not_uploaded: "bg-slate-300",
  processing: "bg-blue-500",
  complete: "bg-emerald-500",
  partial: "bg-amber-500",
  missing: "bg-red-500",
};

const ICONS: Record<string, React.ReactNode> = {
  car: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
      d="M8 7h8a2 2 0 012 2v6a1 1 0 01-1 1h-1m-10 0H5a1 1 0 01-1-1V9a2 2 0 012-2zm0 9v2m0-2h8m0 0v2m-4-11V7"
    />
  ),
  plane: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
      d="M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
    />
  ),
  "id-card": (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.8}
      d="M3 6h18a1 1 0 011 1v10a1 1 0 01-1 1H3a1 1 0 01-1-1V7a1 1 0 011-1zm4 4a2 2 0 100 4 2 2 0 000-4zm5 0h6m-6 3h4"
    />
  ),
};

export function Sidebar({ docStates, docOrder, selectedId, onSelect }: SidebarProps) {
  return (
    <nav className="w-full md:w-60 flex-shrink-0">
      <div className="bg-slate-800 rounded-xl p-3 md:min-h-[480px]">
        <div className="px-2 py-2 mb-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Document Types
          </p>
        </div>
        <ul className="space-y-1">
          {docOrder.map((id) => {
            const doc = docStates[id];
            const isSelected = id === selectedId;
            return (
              <li key={id}>
                <button
                  onClick={() => onSelect(id)}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-left transition-all duration-150 ${
                    isSelected
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <svg
                    className="w-5 h-5 flex-shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    {ICONS[doc.docType.icon]}
                  </svg>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{doc.docType.shortLabel}</p>
                    <p
                      className={`text-xs truncate ${
                        isSelected ? "text-blue-200" : "text-slate-500"
                      }`}
                    >
                      {doc.status === "not_uploaded"
                        ? "Not uploaded"
                        : doc.status === "processing"
                          ? `Processing ${doc.ocrProgress}%`
                          : `${doc.fieldResults.filter((r) => r.found && !r.malformed).length}/${doc.docType.fields.length} fields`}
                    </p>
                  </div>
                  <span
                    className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${STATUS_DOT[doc.status]}`}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
