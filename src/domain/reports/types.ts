/**
 * Report exports (M14-07, `ExportJob`) and scheduled reports (M14-06, `ScheduledReport`), both in
 * the backend contract. `parameters` is untyped there; its keys (`project`, `format`, `language`)
 * and the dataset names are the ones apps/reporting reads on backend `develop`.
 */
export type ExportDataset = "portfolio_summary" | "project_expenses" | "project_invoices" | "project_tasks" | "project_health";
export type ExportFormat = "xlsx" | "csv" | "pdf";
export type ExportStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
export type ReportLanguage = "fr" | "en";

export interface ExportRequest {
  readonly dataset: ExportDataset;
  readonly format: ExportFormat;
  readonly language: ReportLanguage;
  readonly projectId: string | null;
}

export interface ExportJob {
  readonly id: string;
  readonly reportType: string;
  readonly format: ExportFormat | null;
  readonly projectId: string | null;
  readonly status: ExportStatus;
  readonly errorMessage: string;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly fileSizeBytes: number | null;
}

export type ReportFrequency = "WEEKLY" | "MONTHLY";

export interface ScheduledReport {
  readonly id: string;
  /** The list endpoint has no organization filter: rows of every organization of the user come back. */
  readonly organizationId: string;
  readonly name: string;
  readonly projectId: string | null;
  readonly frequency: ReportFrequency;
  readonly language: ReportLanguage;
  readonly recipients: readonly string[];
  readonly isActive: boolean;
  readonly lastSentPeriod: string;
  readonly createdAt: string;
}

export interface ScheduledReportInput {
  readonly name: string;
  readonly projectId: string | null;
  readonly frequency: ReportFrequency;
  readonly language: ReportLanguage;
  readonly recipients: readonly string[];
  readonly isActive: boolean;
}
