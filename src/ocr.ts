// Tesseract.js ships a CommonJS source as its "main" entry, which breaks
// Vite's ESM transform in the browser ("require is not defined"). Import
// the pre-built ESM bundle directly from the dist folder instead.
import Tesseract from "tesseract.js/dist/tesseract.esm.min.js";

interface OcrResult {
  data: { text: string };
}

interface LoggerMessage {
  status: string;
  progress: number;
}

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/**
 * Run Tesseract OCR on an image File.
 * Calls onProgress with a 0-100 progress value.
 * Returns the extracted text.
 */
export async function runOcr(
  file: File,
  onProgress: (progress: number) => void
): Promise<string> {
  const result = (await Tesseract.recognize(file, "eng", {
    logger: (m: LoggerMessage) => {
      if (m.status === "recognizing text") {
        onProgress(Math.round(m.progress * 100));
      }
    },
  })) as OcrResult;
  return result.data.text;
}

export function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

export function isImage(file: File): boolean {
  const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  const imageExtensions = /\\.(?:jpe?g|png|webp|gif)$/i;
  return imageTypes.has(file.type) || imageExtensions.test(file.name);
}

export function isSupportedFile(file: File): boolean {
  return (isImage(file) || isPdf(file)) && file.size <= MAX_FILE_SIZE_BYTES;
}
