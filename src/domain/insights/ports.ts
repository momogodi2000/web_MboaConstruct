import { type Page, type PageQuery } from "../shared/page";
import {
  type BimElement,
  type BimFile,
  type BudgetAnomaly,
  type Certification,
  type ComplianceChecklist,
  type DelayRisk,
  type Guarantee,
  type ItemStatus,
  type LeaveRequest,
  type PortfolioKpis,
  type ProjectDashboard,
  type SCurve,
} from "./types";

export interface InsightsRepository {
  portfolio(orgId: string): Promise<PortfolioKpis>;
  projectDashboard(projectId: string): Promise<ProjectDashboard>;
  sCurve(projectId: string): Promise<SCurve>;
  anomalies(projectId: string, query: PageQuery): Promise<Page<BudgetAnomaly>>;
  delayRisks(projectId: string, query: PageQuery): Promise<Page<DelayRisk>>;
  bimFiles(query: PageQuery): Promise<Page<BimFile>>;
  bimElements(fileId: string, query: PageQuery): Promise<Page<BimElement>>;
  workers(orgId: string): Promise<ReadonlyMap<string, string>>;
  certifications(orgId: string, query: PageQuery & { valid?: boolean }): Promise<Page<Certification>>;
  leaveRequests(orgId: string, query: PageQuery): Promise<Page<LeaveRequest>>;
  decideLeave(orgId: string, leave: LeaveRequest, decision: "approve" | "reject", reason?: string): Promise<void>;
  guarantees(orgId: string, query: PageQuery): Promise<Page<Guarantee>>;
  checklists(orgId: string, query: PageQuery): Promise<Page<ComplianceChecklist>>;
  setItemStatus(orgId: string, checklistId: string, itemId: string, status: ItemStatus): Promise<void>;
}
