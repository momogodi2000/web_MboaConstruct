import { type ReportRepository } from "@/domain/reports/ports";
import { validateSchedule } from "@/domain/reports/rules";
import { type ExportRequest, type ScheduledReportInput } from "@/domain/reports/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function reportUseCases(repo: ReportRepository) {
  return {
    requestExport: (organizationId: string, request: ExportRequest) => repo.requestExport(organizationId, request),
    exportJob: (id: string) => repo.exportJob(id),
    download: (id: string) => repo.download(id),
    schedules: (page: number) => repo.schedules({ page, pageSize: PAGE }),
    async createSchedule(organizationId: string, input: ScheduledReportInput) {
      const errors = validateSchedule(input);
      if (errors.length) invalid(errors);
      return repo.createSchedule(organizationId, { ...input, name: input.name.trim() });
    },
    setActive: (id: string, isActive: boolean) => repo.updateSchedule(id, { isActive }),
    deleteSchedule: (id: string) => repo.deleteSchedule(id),
  };
}
