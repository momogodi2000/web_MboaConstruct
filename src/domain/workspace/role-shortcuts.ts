import { type DashboardKind } from "./dashboards";

/**
 * Role dashboards (WE §13, Wave 5): the screens each of the 10 roles opens most, as shortcuts.
 * A shortcut is shown only when the member can read at least one of its features (`null` = every
 * member); the API still decides access on the screen itself.
 */
export interface RoleShortcut {
  readonly key: string;
  /** Path under the workspace (`/workspace/{orgId}/…`), or an absolute area path. */
  readonly path: string;
  readonly area: "workspace" | "admin" | "platform";
  readonly features: readonly string[] | null;
}

const w = (key: string, path: string, features: readonly string[] | null): RoleShortcut => ({ key, path, area: "workspace", features });

const APPROVALS = w("approvals", "approvals", ["M5-05", "M6-01", "M6-02", "M6-03"]);
const CALENDAR = w("calendar", "calendar", ["M3-03"]);
const TASKS = w("tasks", "operations/tasks", ["M3-03"]);
const SEARCH = w("search", "search", null);
const REPORTS = w("reports", "reports", ["M14-07", "M14-06"]);
const SUPPORT = w("support", "support", null);

const BY_KIND: Record<DashboardKind, readonly RoleShortcut[]> = {
  project_manager: [APPROVALS, TASKS, CALENDAR, w("contracts", "operations/contracts", ["M3-18"]), w("site", "operations/site", ["M4-01", "M4-17"]), REPORTS],
  engineer: [TASKS, w("equipment", "operations/equipment", ["M3-14"]), w("quality", "operations/quality", ["M4-13"]), w("site", "operations/site", ["M4-01", "M4-17"]), CALENDAR, SEARCH],
  finance: [APPROVALS, w("finance", "operations/finance", ["M6-10", "M6-12"]), w("contracts", "operations/contracts", ["M3-18"]), w("invoices", "portal/invoices", ["M6-01", "M6-02", "M6-03"]), REPORTS],
  documents: [w("circuits", "operations/circuits", ["M5-05", "M5-06"]), w("documents", "portal/documents", ["M5-01"]), APPROVALS, w("defects", "portal/defects", ["M13-02"]), SEARCH],
  technician: [w("site", "operations/site", ["M4-01", "M4-17"]), w("quality", "operations/quality", ["M4-13"]), TASKS, CALENDAR, SUPPORT],
  client: [w("documents", "portal/documents", ["M5-01"]), w("invoices", "portal/invoices", ["M6-01", "M6-02", "M6-03"]), w("payments", "portal/payments", ["M6-09"]), w("defects", "portal/defects", ["M13-02"]), w("discussions", "portal/discussions", ["M7-02"]), SUPPORT],
  supplier: [w("supplier", "portal/supplier", ["M11-02"]), w("discussions", "portal/discussions", ["M7-02"]), SUPPORT],
  subcontractor: [w("documents", "portal/documents", ["M5-01"]), w("discussions", "portal/discussions", ["M7-02"]), w("invoices", "portal/invoices", ["M6-01", "M6-02", "M6-03"]), CALENDAR, SUPPORT],
  org_admin: [
    { key: "members", path: "members", area: "admin", features: null },
    { key: "billing", path: "billing", area: "admin", features: null },
    { key: "security", path: "security", area: "admin", features: null },
    { key: "audit", path: "audit", area: "admin", features: null },
    APPROVALS,
    REPORTS,
  ],
  platform: [{ key: "console", path: "/super-admin", area: "platform", features: null }, SEARCH],
};

export const roleShortcuts = (kind: DashboardKind): readonly RoleShortcut[] => BY_KIND[kind];

export function shortcutHref(s: RoleShortcut, orgId: string): string {
  if (s.area === "platform") return s.path;
  return s.area === "admin" ? `/admin/${orgId}/${s.path}` : `/workspace/${orgId}/${s.path}`;
}

/** Shortcuts the member can use: no feature needed, or at least one feature readable. */
export function visibleShortcuts(kind: DashboardKind, can: (feature: string) => boolean, isAdmin: boolean): RoleShortcut[] {
  return roleShortcuts(kind).filter((s) => (s.area === "admin" ? isAdmin : !s.features || s.features.some(can)));
}
