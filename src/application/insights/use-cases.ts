import { type InsightsRepository } from "@/domain/insights/ports";
import { canDecideLeave, isItemStatus, validateRejection } from "@/domain/insights/rules";
import { type BimElement, type LeaveRequest } from "@/domain/insights/types";
import { invalid } from "@/domain/shared/errors";
import { MAX_PAGE_SIZE, type Page } from "@/domain/shared/page";

const PAGE = 25;
/** The light viewer loads at most this many elements (pages of 100, the API maximum); the table pages normally. */
export const VIEWER_ELEMENT_LIMIT = 500;

/** Executive reporting, AI insights, light BIM, HR and compliance (read-mostly web views). */
export function insightsUseCases(repo: InsightsRepository) {
  return {
    portfolio: (orgId: string) => repo.portfolio(orgId),
    projectDashboard: (projectId: string) => repo.projectDashboard(projectId),
    sCurve: (projectId: string) => repo.sCurve(projectId),
    anomalies: (projectId: string, page: number) => repo.anomalies(projectId, { page, pageSize: PAGE }),
    delayRisks: (projectId: string, page: number) => repo.delayRisks(projectId, { page, pageSize: PAGE }),
    bimFiles: () => repo.bimFiles({ page: 1, pageSize: 100 }),
    bimElements: (fileId: string, page: number) => repo.bimElements(fileId, { page, pageSize: PAGE }),
    async viewerElements(fileId: string): Promise<Page<BimElement>> {
      const first = await repo.bimElements(fileId, { page: 1, pageSize: MAX_PAGE_SIZE });
      const pages = Math.min(Math.ceil(first.count / MAX_PAGE_SIZE), VIEWER_ELEMENT_LIMIT / MAX_PAGE_SIZE);
      const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => repo.bimElements(fileId, { page: i + 2, pageSize: MAX_PAGE_SIZE })));
      return { ...first, items: [first, ...rest].flatMap((p) => p.items), hasNext: first.count > pages * MAX_PAGE_SIZE };
    },
    workers: (orgId: string) => repo.workers(orgId),
    certifications: (orgId: string, page: number, validity: "" | "valid" | "invalid" = "") =>
      repo.certifications(orgId, { page, pageSize: PAGE, valid: validity === "" ? undefined : validity === "valid" }),
    leaveRequests: (orgId: string, page: number) => repo.leaveRequests(orgId, { page, pageSize: PAGE }),
    async approveLeave(orgId: string, leave: LeaveRequest) {
      if (!canDecideLeave(leave)) invalid([{ field: null, code: "INVALID_STATE", message: "invalid_state" }]);
      return repo.decideLeave(orgId, leave, "approve");
    },
    async rejectLeave(orgId: string, leave: LeaveRequest, reason: string) {
      if (!canDecideLeave(leave)) invalid([{ field: null, code: "INVALID_STATE", message: "invalid_state" }]);
      const errors = validateRejection(reason);
      if (errors.length) invalid(errors);
      return repo.decideLeave(orgId, leave, "reject", reason.trim());
    },
    guarantees: (orgId: string, page: number) => repo.guarantees(orgId, { page, pageSize: PAGE }),
    checklists: (orgId: string, page: number) => repo.checklists(orgId, { page, pageSize: 10 }),
    async setItemStatus(orgId: string, checklistId: string, itemId: string, status: string) {
      if (!isItemStatus(status)) invalid([{ field: "status", code: "INVALID", message: "invalid_choice" }]);
      return repo.setItemStatus(orgId, checklistId, itemId, status);
    },
  };
}
