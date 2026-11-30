import { useRef, useState, useCallback } from "react";
import type { DocTypeDef } from "../types";
import { isSupportedFile } from "../ocr";

interface UploadAreaProps {
  docType: DocTypeDef;
  onFileSelected: (file: File) => void;
  fileName: string | null;
  filePreviewUrl: string | null;
  fileSize: number | null;
  isProcessing: boolean;
  ocrProgress: number;
  error: string | null;
  onClear: () => void;
}

export function UploadArea({
  docType,
  onFileSelected,
  fileName,
  filePreviewUrl,
  fileSize,
  isProcessing,
  ocrProgress,
  error,
  onClear,
}: UploadAreaProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        const file = files[0];
        if (isSupportedFile(file)) {
          onFileSelected(file);
        }
      }
    },
    [onFileSelected]
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onFileSelected(files[0]);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-4">
      {!fileName && !isProcessing && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all duration-200 ${
            isDragging
              ? "border-blue-500 bg-blue-50 scale-[1.01]"
              : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/50"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={handleInputChange}
            className="hidden"
          />
          <div className="flex flex-col items-center gap-3">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center transition-colors duration-200 ${
                isDragging ? "bg-blue-200" : "bg-slate-200"
              }`}
            >
              <svg
                className={`w-8 h-8 transition-transform duration-200 ${
                  isDragging ? "text-blue-600 -translate-y-1" : "text-slate-500"
                }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
            </div>
            <div>
              <p className="text-base font-medium text-slate-700">
                {isDragging ? "Drop file here" : "Drag & drop or click to upload"}
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Image (PNG, JPG) or PDF file for {docType.shortLabel}
              </p>
            </div>
          </div>
        </div>
      )}

      {(fileName || isProcessing) && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden animate-fade-in">
          {/* File header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
            <div className="flex items-center gap-2 min-w-0">
              <svg
                className="w-5 h-5 text-slate-400 flex-shrink-0"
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
              <span className="text-sm font-medium text-slate-700 truncate">{fileName}</span>
              {fileSize !== null && (
                <span className="text-xs text-slate-400 flex-shrink-0">
                  {formatFileSize(fileSize)}
                </span>
              )}
            </div>
            {!isProcessing && (
              <button
                onClick={onClear}
                className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded"
                aria-label="Remove file"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
          </div>

          {/* Preview area */}
          <div className="p-4">
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <div className="w-12 h-12 rounded-full border-4 border-slate-200 border-t-blue-500 animate-spin" />
                <div className="text-center">
                  <p className="text-sm font-medium text-slate-700">Analyzing document</p>
                  <p className="text-sm text-slate-500 mt-1">
                    Reading text and license barcode — {ocrProgress}%
                  </p>
                </div>
                <div className="w-full max-w-xs bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-2 rounded-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${ocrProgress}%` }}
                  />
                </div>
              </div>
            ) : filePreviewUrl ? (
              <div className="flex justify-center bg-slate-50 rounded-lg p-4 max-h-96 overflow-auto">
                <img
                  src={filePreviewUrl}
                  alt={`${docType.shortLabel} preview`}
                  className="max-w-full max-h-80 object-contain rounded shadow-sm"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <svg className="w-12 h-12 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <p className="text-sm">PDF uploaded — preview not available</p>
              </div>
            )}
          </div>

          {error && (
            <div className="px-4 pb-4">
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2">
                <svg
                  className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <p className="text-sm text-red-700">{error}</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
