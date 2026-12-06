import { type ApiClient, call } from "./client";

/**
 * Endpoints the web consumes before they exist in docs/api/openapi.yml on backend `develop`.
 * Each one follows the backend sprint plan (Sprint 19: `apps/support`, endpoint families of
 * support_services.md §26; Sprints 20–21: workflow engine inbox, global search, My Workspace) and is served by the e2e mock API in the same shape. A unit test
 * (tests/unit/infrastructure/planned.test.ts) fails as soon as one of them appears in the
 * synced contract, so it is moved to the typed client instead of staying hand-written.
 */
export const PLANNED_ENDPOINTS = [
  // Sprint 19 — public help center and forms
  "GET /api/v1/support/knowledge-base/categories/",
  "GET /api/v1/support/knowledge-base/articles/",
  "GET /api/v1/support/knowledge-base/articles/{slug}/",
  "POST /api/v1/support/knowledge-base/articles/{slug}/feedback/",
  "POST /api/v1/support/public-requests/",
  "GET /api/v1/support/incidents/",
  // Sprint 19 — customer support center
  "GET /api/v1/support/departments/",
  "GET /api/v1/support/categories/",
  "GET /api/v1/support/tickets/",
  "POST /api/v1/support/tickets/",
  "GET /api/v1/support/tickets/{id}/",
  "GET /api/v1/support/tickets/{id}/messages/",
  "POST /api/v1/support/tickets/{id}/messages/",
  "POST /api/v1/support/tickets/{id}/reopen/",
  "POST /api/v1/support/tickets/{id}/cancel/",
  "POST /api/v1/support/surveys/",
  "POST /api/v1/support/diagnostics/",
  "GET /api/v1/support/conversations/availability/",
  "GET /api/v1/support/conversations/",
  "POST /api/v1/support/conversations/",
  "GET /api/v1/support/conversations/{id}/",
  "GET /api/v1/support/conversations/{id}/messages/",
  "POST /api/v1/support/conversations/{id}/messages/",
  "GET /api/v1/support/feedback/",
  "POST /api/v1/support/feedback/",
  "GET /api/v1/support/access-requests/",
  "POST /api/v1/support/access-requests/",
  "POST /api/v1/support/access-requests/{id}/{decision}/",
  // Sprint 19 — Super Admin support console
  "GET /api/v1/support/tickets/{id}/notes/",
  "POST /api/v1/support/tickets/{id}/notes/",
  "GET /api/v1/support/tickets/{id}/history/",
  "GET /api/v1/support/tickets/{id}/customer/",
  "POST /api/v1/support/tickets/{id}/transition/",
  "POST /api/v1/support/tickets/{id}/priority/",
  "POST /api/v1/support/tickets/{id}/assign/",
  "POST /api/v1/support/tickets/{id}/escalate/",
  "GET /api/v1/support/agents/",
  "GET /api/v1/support/sla-policies/",
  "GET /api/v1/support/canned-responses/",
  "GET /api/v1/support/knowledge-base/admin/articles/",
  "POST /api/v1/support/knowledge-base/admin/articles/{slug}/status/",
  "POST /api/v1/support/feedback/{id}/status/",
  "GET /api/v1/support/complaints/",
  "POST /api/v1/support/incidents/",
  "PATCH /api/v1/support/incidents/{id}/",
  "GET /api/v1/support/customer-success/accounts/",
  "GET /api/v1/support/analytics/overview/",
  // Sprint 20 — workflow engine approval inbox, global search, My Workspace calendar
  "GET /api/v1/workflows/inbox/",
  "GET /api/v1/workflows/inbox/{id}/",
  "POST /api/v1/workflows/inbox/{id}/decision/",
  "GET /api/v1/search/",
  "GET /api/v1/my-workspace/calendar/",
  // Sprint 21 — bulk import centre (templates, upload with validation report, confirm, cancel)
  "GET /api/v1/imports/templates/",
  "GET /api/v1/imports/",
  "POST /api/v1/imports/",
  "GET /api/v1/imports/{id}/",
  "POST /api/v1/imports/{id}/confirm/",
  "POST /api/v1/imports/{id}/cancel/",
  // Sprint 22 — M15 equipment (fuel, work orders) and M16 contracts (lifecycle, claims, obligations)
  "GET /api/v1/equipment/{id}/fuel-logs/",
  "GET /api/v1/equipment/{id}/work-orders/",
  "GET /api/v1/contracts/",
  "POST /api/v1/contracts/{id}/transition/",
  "GET /api/v1/contracts/{id}/claims/",
  "POST /api/v1/contracts/claims/{id}/decision/",
  "GET /api/v1/contracts/{id}/obligations/",
  // Sprint 23 — handover and warranty, client defect portal
  "GET /api/v1/handover/warranties/",
  "GET /api/v1/handover/defects/",
  "POST /api/v1/handover/defects/",
  "POST /api/v1/handover/defects/{id}/transition/",
  // Sprint 24 — Super Admin SaaS operations: CRM (SALES sub-role), financial metrics, feature flags
  "GET /api/v1/platform/crm/leads/",
  "POST /api/v1/platform/crm/leads/",
  "POST /api/v1/platform/crm/leads/{id}/stage/",
  "GET /api/v1/platform/metrics/financial/",
  "GET /api/v1/platform/feature-flags/",
  "PATCH /api/v1/platform/feature-flags/{id}/",
] as const;

export type PlannedEndpoint = (typeof PLANNED_ENDPOINTS)[number];

interface PlannedOptions {
  readonly path?: Record<string, string>;
  readonly query?: Record<string, string | number | boolean | undefined>;
  readonly body?: unknown;
}

type Untyped = Record<string, (path: string, init: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }>>;

/** Calls a planned endpoint through the same client (auth, locale, idempotency, envelope, errors). */
export async function planned(api: ApiClient, endpoint: PlannedEndpoint, options: PlannedOptions = {}): Promise<unknown> {
  const [method, path] = endpoint.split(" ") as [string, string];
  const query = Object.fromEntries(Object.entries(options.query ?? {}).filter(([, v]) => v !== undefined && v !== ""));
  const fn = (api as unknown as Untyped)[method]!;
  return call(fn.call(api, path, { params: { path: options.path, query }, body: options.body }));
}
