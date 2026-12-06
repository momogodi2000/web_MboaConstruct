/** Import jobs (Wave 3): CSV and Excel files validated on the server before anything is written. */
export type ImportKind = "TASKS" | "PERSONNEL" | "SUPPLIERS" | "PRICE_ITEMS" | "BOQ" | "EQUIPMENT";

export type ImportStatus = "UPLOADED" | "VALIDATING" | "VALIDATED" | "FAILED" | "IMPORTING" | "COMPLETED" | "CANCELLED";

export interface ImportColumn {
  readonly name: string;
  readonly required: boolean;
  /** text, number, date, decimal, email, enum… (display only). */
  readonly type: string;
}

export interface ImportTemplate {
  readonly kind: ImportKind;
  readonly columns: readonly ImportColumn[];
  readonly maxBytes: number;
  readonly maxRows: number;
  /** Lower-case extensions without the dot ("csv", "xlsx"). */
  readonly formats: readonly string[];
  /** Whether rows go to one project (tasks, BOQ) or to the organization. */
  readonly needsProject: boolean;
}

export interface ImportIssue {
  readonly row: number;
  readonly column: string | null;
  readonly code: string;
  readonly message: string;
}

export interface ImportJob {
  readonly id: string;
  readonly kind: ImportKind;
  readonly fileName: string;
  readonly status: ImportStatus;
  readonly rowsTotal: number;
  readonly rowsValid: number;
  readonly rowsInvalid: number;
  readonly rowsImported: number;
  readonly projectId: string | null;
  readonly createdAt: string;
  readonly createdByName: string;
  /** First issues found by the server (the full report stays on the server). */
  readonly issues: readonly ImportIssue[];
}

export interface CsvPreview {
  readonly delimiter: "," | ";" | "\t";
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
  /** Cells that a spreadsheet would run as a formula (CSV injection), 1-based row/column. */
  readonly risky: readonly { row: number; column: number }[];
  readonly missingColumns: readonly string[];
  readonly unknownColumns: readonly string[];
}
