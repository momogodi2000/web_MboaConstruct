import { type FieldError } from "../shared/errors";
import { type CouponInput, type KillSwitchInput, type OverrideInput, type Refund, type ReleaseInput } from "./types";

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256 = /^[a-f0-9]{64}$/;
const COUPON = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;
const DECIMAL = /^\d+(?:\.\d{1,2})?$/;

const req = (field: string): FieldError => ({ field, code: "REQUIRED", message: "required" });

/** A release manifest must point to an HTTPS artifact with its SHA-256; the server signs it. */
export function validateRelease(r: ReleaseInput): FieldError[] {
  const errors: FieldError[] = [];
  if (!SEMVER.test(r.version)) errors.push({ field: "version", code: "INVALID_VERSION", message: "invalid_version" });
  if (r.minSupportedVersion && !SEMVER.test(r.minSupportedVersion)) errors.push({ field: "min_supported_version", code: "INVALID_VERSION", message: "invalid_version" });
  if (!/^https:\/\/\S+$/.test(r.downloadUrl)) errors.push({ field: "download_url", code: "INVALID_URL", message: "invalid_https_url" });
  if (!SHA256.test(r.sha256.toLowerCase())) errors.push({ field: "sha256", code: "INVALID_SHA256", message: "invalid_sha256" });
  if (!Number.isInteger(r.sizeBytes) || r.sizeBytes <= 0) errors.push({ field: "size_bytes", code: "INVALID_SIZE", message: "invalid_number" });
  return errors;
}

/** Publishable once: not yet published and not revoked. */
export const canPublishRelease = (r: { publishedAt: string | null; revokedAt: string | null }): boolean => !r.publishedAt && !r.revokedAt;
export const canRevokeRelease = (r: { publishedAt: string | null; revokedAt: string | null }): boolean => !!r.publishedAt && !r.revokedAt;

export function validateCoupon(c: CouponInput): FieldError[] {
  const errors: FieldError[] = [];
  if (!COUPON.test(c.code)) errors.push({ field: "code", code: "INVALID_CODE", message: "invalid_coupon_code" });
  const hasPercent = !!c.percentOff;
  const hasDays = !!c.freeDays;
  if (!hasPercent && !hasDays) errors.push({ field: "percent_off", code: "REQUIRED", message: "coupon_benefit" });
  if (hasPercent && (!DECIMAL.test(c.percentOff ?? "") || Number(c.percentOff) <= 0 || Number(c.percentOff) > 100)) {
    errors.push({ field: "percent_off", code: "OUT_OF_RANGE", message: "range_percent" });
  }
  if (c.freeDays !== undefined && (!Number.isInteger(c.freeDays) || c.freeDays < 0)) errors.push({ field: "free_days", code: "INVALID", message: "invalid_number" });
  if (c.maxRedemptions !== undefined && (!Number.isInteger(c.maxRedemptions) || c.maxRedemptions < 1)) errors.push({ field: "max_redemptions", code: "INVALID", message: "invalid_number" });
  return errors;
}

export function validateOverride(o: OverrideInput): FieldError[] {
  const errors: FieldError[] = [];
  if (!o.organizationId) errors.push(req("organization"));
  if (!o.featureId && !o.metricKey) errors.push({ field: "feature_id", code: "REQUIRED", message: "override_target" });
  if (o.reason.trim().length < 10) errors.push({ field: "reason", code: "TOO_SHORT", message: "reason_min" });
  return errors;
}

export function validateKillSwitch(k: KillSwitchInput): FieldError[] {
  const errors: FieldError[] = [];
  if (!k.provider && !k.method && !k.country) errors.push({ field: "provider", code: "REQUIRED", message: "kill_switch_scope" });
  if (k.reason.trim().length < 10) errors.push({ field: "reason", code: "TOO_SHORT", message: "reason_min" });
  return errors;
}

/** Four-eyes rule: the second approval must come from someone other than the requester. */
export const canSecondApprove = (r: Refund, userId: string): boolean => r.status === "pending_second_approval" && r.requestedBy !== userId;
export const needsManualCompletion = (r: Refund): boolean => r.status === "manual_required";

export const validateAmount = (value: string): boolean => DECIMAL.test(value) && Number(value) > 0;
