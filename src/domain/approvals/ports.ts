import { type Page, type PageQuery } from "../shared/page";
import { type ApprovalItem, type Decision, type InboxFilters } from "./types";

export interface ApprovalRepository {
  inbox(organizationId: string, filters: InboxFilters, query: PageQuery): Promise<Page<ApprovalItem>>;
  item(organizationId: string, id: string): Promise<ApprovalItem>;
  decide(organizationId: string, item: ApprovalItem, decision: Decision, comment: string): Promise<ApprovalItem>;
}
