import { jsPDF } from "jspdf";
import type { ValidationForm, ValidationResponse } from "./validationApi";
import { stateNames } from "./validationApi";

const STATUS_LABELS: Record<ValidationResponse["status"], string> = {
  passed: "PASSED",
  failed: "FAILED",
  review: "NEEDS MANUAL REVIEW",
};

const RESULT_LABELS: Record<string, string> = {
  pass: "PASS",
  fail: "FAIL",
  review: "REVIEW",
  skipped: "SKIPPED",
};

function maskLicenseNumber(value: string): string {
  const compact = value.replace(/-/g, "");
  if (compact.length <= 5) return compact;
  return `${compact[0]}****${compact.slice(-4)}`;
}

function maskDate(value: string): string {
  const year = value.match(/(\d{4})$/)?.[1];
  return year ? `**/**/${year}` : "**/**/****";
}

export function downloadValidationPdf(form: ValidationForm, result: ValidationResponse): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number): void => {
    if (y + needed > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
    }
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("ID Consistency Check Report", margin, y);
  y += 20;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`Generated ${new Date().toLocaleString()} · Screening aid only - not proof of authenticity`, margin, y);
  doc.setTextColor(0);
  y += 28;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`Result: ${STATUS_LABELS[result.status]}`, margin, y);
  y += 24;

  doc.setFontSize(11);
  doc.text(`State: ${stateNames[form.issuingState]} (${form.issuingState})`, margin, y);
  y += 18;
  doc.text(`Mode: ${form.verificationScope === "front" ? "Front only" : form.verificationScope === "back" ? "Back only" : "Front + back"}`, margin, y);
  y += 18;
  doc.text(`Coverage: Low - printed-field checks only`, margin, y);
  y += 24;

  doc.setFontSize(11);
  doc.text("Submitted values (partially masked)", margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const submitted: Array<[string, string]> = [
    ["Front license", maskLicenseNumber(form.licenseNumber)],
    ["Front DOB", maskDate(form.dateOfBirth)],
    ["Back license", maskLicenseNumber(form.backLicenseNumber)],
    ["Back DOB", maskDate(form.backDateOfBirth)],
  ];
  for (const [label, value] of submitted) {
    if (!value.replace(/\*/g, "").trim()) continue;
    ensureSpace(14);
    doc.text(`${label}: ${value}`, margin, y);
    y += 13;
  }
  y += 10;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Consistency checks", margin, y);
  y += 16;

  for (const check of result.checks) {
    ensureSpace(34);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    const label = `${check.name} - ${RESULT_LABELS[check.result] ?? check.result.toUpperCase()}`;
    doc.text(label, margin, y);
    y += 12;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(60);
    const lines = doc.splitTextToSize(check.detail, contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(12);
      doc.text(line, margin + 12, y);
      y += 11;
    }
    doc.setTextColor(0);
    y += 6;
  }

  ensureSpace(40);
  y += 8;
  doc.setFontSize(8);
  doc.setTextColor(100);
  const disclaimer = doc.splitTextToSize(
    "This report reflects automated consistency checks on manually entered values at the time of submission. It does not prove the document is authentic. Verify with an ID scanner and an authoritative source (e.g. the state motor-vehicle agency or an ID verification service).",
    contentWidth,
  ) as string[];
  for (const line of disclaimer) {
    doc.text(line, margin, y);
    y += 10;
  }

  doc.save(`id-check-${form.issuingState.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
