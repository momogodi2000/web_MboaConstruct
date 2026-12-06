import { describe, expect, it } from "vitest";
import { billingAlert, canCancel, canPayCurrentPlan, validateCancellation } from "@/domain/billing/recovery";
import { type SubscriptionDetail } from "@/domain/billing/types";
import { desktopDeepLink, safeScheme } from "@/domain/desktop/deep-link";
import { canSeeSection, normalizeSubRole, platformSections } from "@/domain/platform/capabilities";
import { canMarket, exposure, nextStages, validateFlagChange, validateLead } from "@/domain/saas/rules";
import { type FeatureFlag, type Lead } from "@/domain/saas/types";
import { contextHelp } from "@/domain/support/context-help";
import { roleShortcuts, shortcutHref, visibleShortcuts } from "@/domain/workspace/role-shortcuts";

const ORG = "11111111-1111-4111-8111-111111111111";
const PROJECT = "aaaaaaaa-0000-4000-8000-000000000001";
const codes = (e: readonly { field: string | null; code: string }[]) => e.map((x) => `${x.field}:${x.code}`);

describe("open in desktop deep link", () => {
  it("accepts only an application scheme", () => {
    expect(safeScheme("constructease")).toBe("constructease");
    expect(safeScheme(" ConstructEase ")).toBe("constructease");
    for (const bad of ["", null, undefined, "https", "javascript", "data", "file", "1abc", "a", "construct ease", "ce:"]) expect(safeScheme(bad)).toBeNull();
  });

  it("carries validated identifiers only, never anything else", () => {
    expect(desktopDeepLink("constructease", { kind: "feature", featureId: "P0-07", organizationId: ORG })).toBe(`constructease://open?feature=P0-07&organization=${ORG}`);
    expect(desktopDeepLink("constructease", { kind: "feature", featureId: "M10-01" })).toBe("constructease://open?feature=M10-01");
    expect(desktopDeepLink("constructease", { kind: "project", projectId: PROJECT.toUpperCase(), organizationId: ORG })).toBe(`constructease://open?organization=${ORG}&project=${PROJECT}`);
    expect(desktopDeepLink("constructease", { kind: "document", documentId: PROJECT, organizationId: ORG })).toContain("&document=");
  });

  it("refuses anything that does not validate", () => {
    expect(desktopDeepLink(null, { kind: "feature", featureId: "P0-07" })).toBeNull();
    expect(desktopDeepLink("javascript", { kind: "feature", featureId: "P0-07" })).toBeNull();
    expect(desktopDeepLink("constructease", { kind: "feature", featureId: "P0-07&token=x" })).toBeNull();
    expect(desktopDeepLink("constructease", { kind: "feature", featureId: "P0-07", organizationId: "not-a-uuid" })).toBeNull();
    expect(desktopDeepLink("constructease", { kind: "project", projectId: "../etc", organizationId: ORG })).toBeNull();
    expect(desktopDeepLink("constructease", { kind: "document", documentId: PROJECT, organizationId: "" })).toBeNull();
  });
});

const sub = (s: Partial<SubscriptionDetail> = {}): SubscriptionDetail => ({
  id: "sub-1",
  planCode: "PLAN_PROFESSIONNEL",
  planName: "Professionnel",
  status: "ACTIVE",
  billingCycle: "MONTHLY",
  trialEndsAt: null,
  currentPeriodStart: "2026-12-01T00:00:00Z",
  currentPeriodEnd: "2026-12-31T23:59:59Z",
  scheduledPlanCode: null,
  scheduledAt: null,
  cancelledAt: null,
  cancellationReason: "",
  gracePeriodEndsAt: null,
  readOnlyEndsAt: null,
  ...s,
});

describe("billing portal states", () => {
  it("reads the state and its date from the server, and offers the matching action", () => {
    expect(billingAlert(null)).toBeNull();
    expect(billingAlert(sub())).toBeNull();
    expect(billingAlert(sub({ status: "PAST_DUE", gracePeriodEndsAt: "2026-12-15T00:00:00Z" }))).toEqual({ kind: "past_due", until: "2026-12-15T00:00:00Z", action: "pay", tone: "danger" });
    expect(billingAlert(sub({ status: "READ_ONLY", readOnlyEndsAt: "2027-01-31T00:00:00Z" }))).toMatchObject({ kind: "read_only", action: "pay" });
    expect(billingAlert(sub({ status: "CANCELLED" }))).toMatchObject({ kind: "cancelled", until: "2026-12-31T23:59:59Z", action: "reactivate" });
    expect(billingAlert(sub({ status: "EXPIRED" }))).toMatchObject({ action: "reactivate" });
    expect(billingAlert(sub({ status: "SUSPENDED" }))).toMatchObject({ action: "contact" });
    expect(billingAlert(sub({ status: "TRIALING", trialEndsAt: "2026-12-20T00:00:00Z" }))).toMatchObject({ kind: "trial", action: null });
  });

  it("offers cancellation on a running subscription only, and payment of the current plan when recovering", () => {
    expect(canCancel(sub())).toBe(true);
    expect(canCancel(sub({ status: "GRACE_PERIOD" }))).toBe(true);
    expect(canCancel(sub({ status: "CANCELLED" }))).toBe(false);
    expect(canCancel(sub({ cancelledAt: "2026-12-05T00:00:00Z" }))).toBe(false);
    expect(canCancel(null)).toBe(false);
    expect(canPayCurrentPlan(sub())).toBe(false);
    expect(canPayCurrentPlan(sub({ status: "PAST_DUE" }))).toBe(true);
    expect(canPayCurrentPlan(sub({ status: "EXPIRED" }))).toBe(true);
    expect(canPayCurrentPlan(sub({ status: "SUSPENDED" }))).toBe(false);
  });

  it("asks for a reason within the contract's 500 characters and an explicit confirmation", () => {
    expect(validateCancellation("Fin du chantier", true)).toEqual([]);
    expect(codes(validateCancellation("  ", false))).toEqual(["reason:required", "confirm:required"]);
    expect(codes(validateCancellation("x".repeat(501), true))).toEqual(["reason:too_long"]);
  });
});

const lead = (l: Partial<Lead> = {}): Lead => ({ id: "l", company: "C", contactName: "", email: "", phone: "", country: "CM", source: "", stage: "NEW", marketingConsent: false, consentRecordedAt: null, ownerName: null, organizationId: null, notes: "", updatedAt: "", version: 1, ...l });
const flag = (f: Partial<FeatureFlag> = {}): FeatureFlag => ({ id: "f", key: "k", description: "", featureId: null, stage: "INTERNAL", rolloutPercent: null, organizations: [], updatedAt: "", updatedByName: null, version: 1, ...f });

describe("Super Admin SaaS rules", () => {
  it("validates a prospect: organization, contact, a way to reach them, country and source", () => {
    const ok = { company: "Groupe Ndjock", contactName: "Paul", email: "p@ndjock.cm", phone: "", country: "cm", source: "Salon", marketingConsent: false, notes: "" };
    expect(validateLead(ok)).toEqual([]);
    expect(codes(validateLead({ ...ok, company: "", contactName: "", email: "", country: "CMR", source: " " }))).toEqual(["company:required", "contact_name:required", "email:contact_required", "country:invalid", "source:required"]);
    expect(codes(validateLead({ ...ok, email: "p@", phone: "abc" }))).toEqual(["email:invalid_email", "phone:invalid"]);
  });

  it("moves prospects one stage forward or to lost; markets only with recorded consent", () => {
    expect(nextStages(lead())).toEqual(["CONTACTED", "LOST"]);
    expect(nextStages(lead({ stage: "PROPOSAL" }))).toEqual(["WON", "LOST"]);
    expect(nextStages(lead({ stage: "WON" }))).toEqual([]);
    expect(canMarket(lead({ marketingConsent: true, consentRecordedAt: "2026-11-02T10:00:00Z" }))).toBe(true);
    expect(canMarket(lead({ marketingConsent: true }))).toBe(false);
  });

  it("checks release stage changes: percentage, organizations, reason for the kill switch and steps back", () => {
    const c = { stage: "PROGRESSIVE" as const, rolloutPercent: "25", organizationIds: [], reason: "" };
    expect(validateFlagChange(flag(), c)).toEqual([]);
    expect(codes(validateFlagChange(flag(), { ...c, rolloutPercent: "0" }))).toEqual(["rollout_percent:invalid"]);
    expect(codes(validateFlagChange(flag(), { ...c, rolloutPercent: "100" }))).toEqual(["rollout_percent:invalid"]);
    expect(codes(validateFlagChange(flag(), { ...c, stage: "SELECTED" }))).toEqual(["organizations:required"]);
    expect(codes(validateFlagChange(flag({ stage: "GENERAL" }), { ...c, stage: "KILLED" }))).toEqual(["reason:required"]);
    expect(codes(validateFlagChange(flag({ stage: "GENERAL" }), { ...c, stage: "INTERNAL" }))).toEqual(["reason:required"]);
    expect(validateFlagChange(flag({ stage: "GENERAL" }), { ...c, stage: "KILLED", reason: "Incident de facturation" })).toEqual([]);
    expect(codes(validateFlagChange(flag({ stage: "GENERAL" }), { ...c, stage: "GENERAL" }))).toEqual(["stage:unchanged"]);
    expect([flag(), flag({ stage: "SELECTED" }), flag({ stage: "PROGRESSIVE" }), flag({ stage: "GENERAL" }), flag({ stage: "KILLED" })].map(exposure)).toEqual(["none", "some", "percent", "all", "none"]);
  });

  it("maps the SALES sub-role to the CRM only; metrics and flags follow the existing sub-roles", () => {
    expect(normalizeSubRole("SALES")).toBe("sales");
    expect(platformSections("sales")).toEqual(["dashboard", "crm", "health"]);
    expect(canSeeSection("finance_manager", "metrics")).toBe(true);
    expect(canSeeSection("analyst", "metrics")).toBe(true);
    expect(canSeeSection("release_manager", "flags")).toBe(true);
    expect(canSeeSection("support_agent", "crm")).toBe(false);
    expect(platformSections("platform_owner")).toEqual(expect.arrayContaining(["crm", "metrics", "flags"]));
  });
});

describe("contextual help and role dashboards", () => {
  it("finds the help topic from the kind of screen only", () => {
    expect(contextHelp(`/workspace/${ORG}`)).toEqual({ topic: "dashboard", category: "getting-started" });
    expect(contextHelp(`/workspace/${ORG}/portal/invoices`)).toMatchObject({ topic: "payments", category: "payments" });
    expect(contextHelp(`/workspace/${ORG}/operations/tasks?project=${PROJECT}`)).toMatchObject({ topic: "planning", search: "planning" });
    expect(contextHelp(`/admin/${ORG}/billing`)).toMatchObject({ topic: "billing" });
    expect(contextHelp("/account/support/tickets/t-1")).toMatchObject({ topic: "support" });
    expect(contextHelp("/account/security")).toMatchObject({ topic: "account" });
    expect(contextHelp("/super-admin")).toBeNull();
  });

  it("gives each of the 10 roles its own shortcuts, filtered by what the member can read", () => {
    const kinds = ["project_manager", "engineer", "finance", "documents", "technician", "client", "supplier", "subcontractor", "org_admin", "platform"] as const;
    for (const k of kinds) expect(roleShortcuts(k).length).toBeGreaterThan(1);
    expect(visibleShortcuts("client", (f) => f === "M13-02", false).map((s) => s.key)).toEqual(["defects", "support"]);
    expect(visibleShortcuts("org_admin", () => false, true).map((s) => s.key)).toEqual(["members", "billing", "security", "audit"]);
    expect(visibleShortcuts("org_admin", () => false, false)).toEqual([]);
    const [members] = roleShortcuts("org_admin");
    expect(shortcutHref(members!, ORG)).toBe(`/admin/${ORG}/members`);
    expect(shortcutHref(roleShortcuts("platform")[0]!, ORG)).toBe("/super-admin");
    expect(shortcutHref(roleShortcuts("supplier")[0]!, ORG)).toBe(`/workspace/${ORG}/portal/supplier`);
  });
});
