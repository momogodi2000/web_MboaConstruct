import { type RoleCode } from "./types";

/** Each role gets its own dashboard (WE §13 "Role-specific dashboards"). */
export type DashboardKind =
  | "project_manager"
  | "engineer"
  | "finance"
  | "documents"
  | "technician"
  | "client"
  | "supplier"
  | "subcontractor"
  | "org_admin"
  | "platform";

const KIND: Record<RoleCode, DashboardKind> = {
  CP: "project_manager",
  ING: "engineer",
  FIN: "finance",
  DOC: "documents",
  TEC: "technician",
  CLI: "client",
  FOU: "supplier",
  STR: "subcontractor",
  AO: "org_admin",
  SA: "platform",
};

export const dashboardKind = (role: string | null | undefined): DashboardKind | null =>
  role && role in KIND ? KIND[role as RoleCode] : null;
