import { type FieldError } from "../shared/errors";
import { type OrgMember, type OrgRole, type SeatType, type SecurityPolicy } from "./types";

/** Pure rules of the Admin console. The API remains the authority; these give early feedback. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLE_KEY = /^[a-z][a-z0-9_]{2,39}$/;

export function validateInvitation(email: string, roleKey: string): FieldError[] {
  const errors: FieldError[] = [];
  if (!EMAIL.test(email.trim())) errors.push({ field: "email", code: "INVALID_EMAIL", message: "invalid_email" });
  if (!roleKey) errors.push({ field: "role", code: "REQUIRED", message: "required" });
  return errors;
}

export function validateCustomRole(key: string, name: string): FieldError[] {
  const errors: FieldError[] = [];
  if (!ROLE_KEY.test(key)) errors.push({ field: "key", code: "INVALID_KEY", message: "invalid_role_key" });
  if (!name.trim()) errors.push({ field: "name", code: "REQUIRED", message: "required" });
  return errors;
}

/** Bounds mirror the backend model validators (session 1–720 h, password 8–128). */
export function validateSecurityPolicy(p: Pick<SecurityPolicy, "sessionTtlHours" | "minPasswordLength">): FieldError[] {
  const errors: FieldError[] = [];
  if (!Number.isInteger(p.sessionTtlHours) || p.sessionTtlHours < 1 || p.sessionTtlHours > 720) {
    errors.push({ field: "session_ttl_hours", code: "OUT_OF_RANGE", message: "range_1_720" });
  }
  if (!Number.isInteger(p.minPasswordLength) || p.minPasswordLength < 8 || p.minPasswordLength > 128) {
    errors.push({ field: "min_password_length", code: "OUT_OF_RANGE", message: "range_8_128" });
  }
  return errors;
}

/** The billing owner cannot be removed or demoted from the console (ownership transfer first). */
export const canRemoveMember = (m: OrgMember): boolean => !m.isBillingOwner;
export const canChangeRole = (m: OrgMember): boolean => !m.isBillingOwner && m.status === "active";

/** Roles an AO may assign: AO/SA are not assignable from the member table (web-only staff roles). */
export const assignableRoles = (roles: readonly OrgRole[]): OrgRole[] => roles.filter((r) => r.code !== "SA");

export type SeatCounts = Record<SeatType, number>;

export function seatCounts(members: readonly OrgMember[]): SeatCounts {
  const counts: SeatCounts = { full: 0, light: 0, guest: 0 };
  for (const m of members) if (m.status === "active") counts[m.seatType] += 1;
  return counts;
}
