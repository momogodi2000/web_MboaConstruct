import { type PlatformSubRole } from "./types";

/**
 * Least-privilege display map of the Super Admin sub-roles. Mirrors the capability sets of
 * backend/apps/core/rbac.py (PLATFORM_SUB_ROLE_CAPABILITIES); the API still enforces every call.
 */
export type PlatformSection =
  | "dashboard"
  | "metrics"
  | "organizations"
  | "crm"
  | "transactions"
  | "refunds"
  | "proformas"
  | "coupons"
  | "paymentSwitches"
  | "releases"
  | "flags"
  | "features"
  | "overrides"
  | "devices"
  | "deletions"
  | "backups"
  | "audit"
  | "health"
  | "support";

export const PLATFORM_SECTIONS: readonly PlatformSection[] = [
  "dashboard",
  "metrics",
  "organizations",
  "crm",
  "transactions",
  "refunds",
  "proformas",
  "coupons",
  "paymentSwitches",
  "releases",
  "flags",
  "features",
  "overrides",
  "devices",
  "deletions",
  "backups",
  "audit",
  "health",
  "support",
];

const BY_ROLE: Record<PlatformSubRole, readonly PlatformSection[] | "*"> = {
  platform_owner: "*",
  // plans.propose, payments.manage, refunds.process, proforma.validate, reconciliation, coupons
  finance_manager: ["dashboard", "metrics", "organizations", "transactions", "refunds", "proformas", "coupons", "paymentSwitches", "health"],
  // support.tickets, licenses.inspect, devices.revoke
  support_agent: ["dashboard", "organizations", "devices", "health", "support"],
  // pricing / templates / legal content moderation (no dedicated console endpoint yet)
  content_moderator: ["dashboard", "health", "support"],
  // releases.publish, manifests.manage, releases.revoke
  release_manager: ["dashboard", "releases", "flags", "health"],
  // analytics.deidentified.read
  analyst: ["dashboard", "metrics", "health"],
  // Wave 5 decision (proposed): CRM for the sales team, marketing consent respected
  sales: ["dashboard", "crm", "health"],
};

const KNOWN = new Set(Object.keys(BY_ROLE));

/** Unknown or missing sub-roles fall back to the most restricted view (backend infers owner for superusers). */
export function normalizeSubRole(raw: string | null | undefined): PlatformSubRole | null {
  const v = (raw ?? "").toLowerCase();
  return KNOWN.has(v) ? (v as PlatformSubRole) : null;
}

export function platformSections(role: PlatformSubRole | null): PlatformSection[] {
  if (!role) return ["dashboard"];
  const allowed = BY_ROLE[role];
  return allowed === "*" ? [...PLATFORM_SECTIONS] : PLATFORM_SECTIONS.filter((s) => allowed.includes(s));
}

export const canSeeSection = (role: PlatformSubRole | null, section: PlatformSection): boolean => platformSections(role).includes(section);
