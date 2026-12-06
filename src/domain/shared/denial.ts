/**
 * The six denial reasons the web must tell apart (Web Expansion §14).
 *
 * - permission: the role or the sharing does not allow it ("ask your administrator");
 * - plan: the organization's subscription does not include it (paywall, owners only);
 * - quota: a usage limit is reached;
 * - desktop_exclusive: the user owns it, but it runs only in the desktop app (never a paywall);
 * - suspended: the subscription is lapsed or suspended, so the data is read-only;
 * - unavailable: switched off for a while by the platform.
 */
export type DenialReason =
  | "permission"
  | "plan"
  | "quota"
  | "desktop_exclusive"
  | "suspended"
  | "unavailable";

export const DENIAL_REASONS: readonly DenialReason[] = [
  "permission",
  "plan",
  "quota",
  "desktop_exclusive",
  "suspended",
  "unavailable",
];

const PERMISSION_CODES = new Set([
  "UNAUTHENTICATED",
  "NOT_ORG_MEMBER",
  "NOT_SHARED_WITH_GUEST",
  "PROJECT_ACCESS_DENIED",
  "ROLE_NOT_PERMITTED",
  "ROLE_DENIED",
  "PORTAL_ONLY_ROLE",
  "DESKTOP_ONLY_ROLE",
  "OVERRIDE_BLOCKED",
  "PERMISSION_DENIED",
  "NOT_AUTHENTICATED",
  "UNKNOWN_FEATURE",
]);

const PLAN_CODES = new Set(["PLAN_UPGRADE_REQUIRED", "LIMIT_NOT_INCLUDED", "NOT_IN_PLAN"]);
const QUOTA_CODES = new Set([
  "CREATION_LIMIT_REACHED",
  "CONSUMPTION_QUOTA_EXHAUSTED",
  "QUOTA_EXHAUSTED",
  "QUOTA_EXCEEDED",
  "INSUFFICIENT_CREDITS",
]);

/**
 * Maps a backend reason or error code to a denial reason, or null when the code is not a
 * denial (validation errors, conflicts and so on).
 */
export function denialFromCode(code: string | null | undefined): DenialReason | null {
  if (!code) return null;
  const c = code.toUpperCase();
  if (c === "DESKTOP_EXCLUSIVE") return "desktop_exclusive";
  if (c === "FEATURE_UNAVAILABLE") return "unavailable";
  if (c === "SUBSCRIPTION_INACTIVE" || c.startsWith("SUBSCRIPTION_")) return "suspended";
  if (PLAN_CODES.has(c)) return "plan";
  if (QUOTA_CODES.has(c)) return "quota";
  if (PERMISSION_CODES.has(c)) return "permission";
  return null;
}

/** Only a plan denial may show an upgrade path; never for desktop-exclusive features. */
export function showsUpgrade(reason: DenialReason, isExternalGuest: boolean): boolean {
  return reason === "plan" && !isExternalGuest;
}
