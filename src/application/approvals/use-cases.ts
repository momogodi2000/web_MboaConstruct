import { type ApprovalRepository } from "@/domain/approvals/ports";
import { validateDecision } from "@/domain/approvals/rules";
import { type ApprovalItem, type Decision, type InboxFilters } from "@/domain/approvals/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

export function approvalUseCases(repo: ApprovalRepository) {
  return {
    inbox: (organizationId: string, filters: InboxFilters, page: number) => repo.inbox(organizationId, filters, { page, pageSize: PAGE }),
    item: (organizationId: string, id: string) => repo.item(organizationId, id),
    /** Validates the comment before sending; the server re-checks duties, step and version. */
    async decide(organizationId: string, item: ApprovalItem, decision: Decision, comment: string): Promise<ApprovalItem> {
      const errors = validateDecision(decision, comment);
      if (errors.length) invalid(errors);
      return repo.decide(organizationId, item, decision, comment.trim());
    },
  };
}
