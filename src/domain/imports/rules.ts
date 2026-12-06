import { type FieldError } from "../shared/errors";
import { type CsvPreview, type ImportJob, type ImportKind, type ImportStatus, type ImportTemplate } from "./types";

export const IMPORT_KINDS: readonly ImportKind[] = ["TASKS", "PERSONNEL", "SUPPLIERS", "PRICE_ITEMS", "BOQ", "EQUIPMENT"];
export const TERMINAL: readonly ImportStatus[] = ["FAILED", "COMPLETED", "CANCELLED"];

export const extensionOf = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "");

/** Checks made before upload; the server checks again (type sniffing, size, tenant, rows). */
export function validateFile(file: { name: string; size: number }, template: ImportTemplate): FieldError[] {
  const ext = extensionOf(file.name);
  if (!template.formats.includes(ext)) return [{ field: "file", code: "format", message: "format" }];
  if (file.size === 0) return [{ field: "file", code: "empty", message: "empty" }];
  if (file.size > template.maxBytes) return [{ field: "file", code: "too_large", message: "too_large" }];
  return [];
}

/**
 * OWASP CSV injection: a cell a spreadsheet would evaluate (=, +, -, @, tab, carriage return).
 * A plain negative number is data, not a formula.
 */
export function formulaRisk(cell: string): boolean {
  if (!cell) return false;
  if (/^-\d+([.,]\d+)?$/.test(cell.trim())) return false;
  return /^[=+\-@\t\r]/.test(cell);
}

function detectDelimiter(line: string): CsvPreview["delimiter"] {
  const count = (d: string) => line.split(d).length - 1;
  const candidates: CsvPreview["delimiter"][] = [";", ",", "\t"];
  return candidates.reduce((best, d) => (count(d) > count(best) ? d : best), ",");
}

/** RFC 4180 parsing (quotes, doubled quotes, line breaks inside quotes) of the first lines only. */
export function parseCsv(text: string, delimiter: string, maxRows: number): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length && rows.length < maxRows; i += 1) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (rows.length < maxRows && (cell !== "" || row.length)) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const norm = (s: string) => s.trim().toLowerCase();

/** Preview of a CSV file: first rows, column check against the template, formula-like cells. */
export function previewCsv(text: string, template: ImportTemplate, maxRows = 10): CsvPreview {
  const firstLine = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
  const delimiter = detectDelimiter(firstLine);
  const [header = [], ...rows] = parseCsv(text, delimiter, maxRows + 1);
  const names = header.map(norm);
  const expected = template.columns.map((c) => norm(c.name));
  const risky: { row: number; column: number }[] = [];
  rows.forEach((r, i) => r.forEach((c, j) => formulaRisk(c) && risky.push({ row: i + 2, column: j + 1 })));
  return {
    delimiter,
    header,
    rows,
    risky,
    missingColumns: template.columns.filter((c) => c.required && !names.includes(norm(c.name))).map((c) => c.name),
    unknownColumns: header.filter((h) => h.trim() && !expected.includes(norm(h))),
  };
}

export const isTerminal = (job: ImportJob) => TERMINAL.includes(job.status);
export const canConfirm = (job: ImportJob) => job.status === "VALIDATED" && job.rowsValid > 0;
export const canCancel = (job: ImportJob) => job.status === "UPLOADED" || job.status === "VALIDATING" || job.status === "VALIDATED";
/** Progress shown while the server validates or imports (0–100). */
export function progress(job: ImportJob): number {
  if (job.status === "COMPLETED") return 100;
  if (job.status === "IMPORTING" && job.rowsValid > 0) return Math.min(99, Math.round((job.rowsImported / job.rowsValid) * 100));
  return job.status === "VALIDATED" ? 100 : 0;
}

/** CSV template the user can fill in: header row only, separator `;` (Excel in French). */
export function templateCsv(template: ImportTemplate): string {
  return `\uFEFF${template.columns.map((c) => (/[;"\n]/.test(c.name) ? `"${c.name.replace(/"/g, '""')}"` : c.name)).join(";")}\r\n`;
}
