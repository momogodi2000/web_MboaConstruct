import { denialFromCode, type DenialReason } from "../shared/denial";
import { EXTERNAL_GUEST_ROLES, type RoleCode, type WorkspaceContext } from "./types";

export interface AccessDecision {
  readonly allowed: boolean;
  readonly denial: DenialReason | null;
  readonly reasonCode: string;
}

const UNKNOWN: AccessDecision = { allowed: false, denial: "permission", reasonCode: "UNKNOWN_FEATURE" };

/**
 * What the context says about one feature. This only decides what to display: the API still
 * authorizes every call and its answer wins.
 */
export function featureDecision(ctx: WorkspaceContext, featureId: string, write = false): AccessDecision {
  const f = ctx.features[featureId];
  if (!f) return UNKNOWN;
  if (write) {
    return f.canWrite
      ? { allowed: true, denial: null, reasonCode: "ALLOWED" }
      : { allowed: false, denial: denialFromCode(f.writeReasonCode) ?? "permission", reasonCode: f.writeReasonCode };
  }
  return f.allowed
    ? { allowed: true, denial: null, reasonCode: "ALLOWED" }
    : { allowed: false, denial: denialFromCode(f.reasonCode) ?? "permission", reasonCode: f.reasonCode };
}

/** True when any of the features is readable. */
export const anyAllowed = (ctx: WorkspaceContext, featureIds: readonly string[]): boolean =>
  featureIds.some((id) => featureDecision(ctx, id).allowed);

export const activeRole = (ctx: WorkspaceContext): RoleCode | null => {
  const code = ctx.activeOrganization?.roleCode;
  return code ? (code as RoleCode) : ctx.user.isPlatformAdmin ? "SA" : null;
};

export const isExternalGuest = (role: string | null | undefined): boolean =>
  !!role && (EXTERNAL_GUEST_ROLES as readonly string[]).includes(role);

/** Organization administration is web-only and reserved to AO (WE §6.2). */
export const canOpenAdmin = (ctx: WorkspaceContext): boolean => ctx.activeOrganization?.roleCode === "AO";

/** Platform administration is reserved to Super Admin accounts (WE §6.1). */
export const canOpenSuperAdmin = (ctx: WorkspaceContext): boolean => ctx.user.isPlatformAdmin;

/** Billing details are for the organization administrator (owner / billing authority) only. */
export const canSeeBilling = (ctx: WorkspaceContext): boolean => canOpenAdmin(ctx);

export const isReadOnly = (ctx: WorkspaceContext): boolean => !!ctx.subscription?.readOnly;
