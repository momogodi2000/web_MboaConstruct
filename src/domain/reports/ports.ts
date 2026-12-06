import { type Page, type PageQuery } from "../shared/page";
import { type ExportJob, type ExportRequest, type ScheduledReport, type ScheduledReportInput } from "./types";

export interface ReportRepository {
  requestExport(organizationId: string, request: ExportRequest): Promise<ExportJob>;
  exportJob(id: string): Promise<ExportJob>;
  download(id: string): Promise<Blob>;
  schedules(query: PageQuery): Promise<Page<ScheduledReport>>;
  createSchedule(organizationId: string, input: ScheduledReportInput): Promise<ScheduledReport>;
  updateSchedule(id: string, patch: Partial<ScheduledReportInput>): Promise<ScheduledReport>;
  deleteSchedule(id: string): Promise<void>;
}
