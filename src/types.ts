export type DocTypeId = "i94" | "drivers_license" | "green_card";

export interface FieldDef {
  key: string;
  label: string;
  /** Regex pattern to search for in OCR text. Empty string = keyword-only detection. */
  pattern: string;
  /** Keywords that hint the field label is present (case-insensitive search). */
  keywords: string[];
  /** OCR label patterns for numbered or abbreviated document fields. */
  labelPatterns?: string[];
  /** Short description of what we expect to find. */
  description: string;
}

export interface DocTypeDef {
  id: DocTypeId;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
  fields: FieldDef[];
}

export interface FieldResult {
  key: string;
  label: string;
  found: boolean;
  /** The matched text snippet (trimmed). */
  matchedText: string | null;
  /** True if the field was detected but the format looks wrong. */
  malformed: boolean;
}

export type DocStatus = "not_uploaded" | "processing" | "complete" | "partial" | "missing";

export interface DocState {
  docType: DocTypeDef;
  fileName: string | null;
  filePreviewUrl: string | null;
  fileSize: number | null;
  status: DocStatus;
  ocrText: string | null;
  ocrProgress: number;
  fieldResults: FieldResult[];
  uploadedAt: string | null;
  error: string | null;
}
