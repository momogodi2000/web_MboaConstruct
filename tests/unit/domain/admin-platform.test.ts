import { describe, expect, it } from "vitest";
import { assignableRoles, canChangeRole, canRemoveMember, seatCounts, validateCustomRole, validateInvitation, validateSecurityPolicy } from "@/domain/admin/rules";
import { type OrgMember, type OrgRole } from "@/domain/admin/types";
import { canSeeSection, normalizeSubRole, PLATFORM_SECTIONS, platformSections } from "@/domain/platform/capabilities";
import {
  canPublishRelease,
  canRevokeRelease,
  canSecondApprove,
  needsManualCompletion,
  validateAmount,
  validateCoupon,
  validateKillSwitch,
  validateOverride,
  validateRelease,
} from "@/domain/platform/rules";
import { type Refund, type ReleaseInput } from "@/domain/platform/types";
import { DomainError, invalid } from "@/domain/shared/errors";

const member = (over: Partial<OrgMember> = {}): OrgMember => ({
  id: "m1",
  userId: "u1",
  email: "a@b.cm",
  firstName: "A",
  lastName: "B",
  roleKey: "CP",
  roleName: "Chef de projet",
  seatType: "full",
  isBillingOwner: false,
  status: "active",
  createdAt: "2026-01-01T00:00:00Z",
  version: 1,
  ...over,
});

const fields = (errors: { field: string | null }[]) => errors.map((e) => e.field);

describe("admin rules (M1/M8)", () => {
  it("validates invitations", () => {
    expect(validateInvitation("x@y.cm", "CP")).toEqual([]);
    expect(fields(validateInvitation("nope", ""))).toEqual(["email", "role"]);
  });

  it("validates custom role keys and names", () => {
    expect(validateCustomRole("site_lead", "Chef de site")).toEqual([]);
    expect(fields(validateCustomRole("Bad Key", " "))).toEqual(["key", "name"]);
    expect(fields(validateCustomRole("ab", "x"))).toEqual(["key"]);
  });

  it("bounds the security policy like the backend validators", () => {
    expect(validateSecurityPolicy({ sessionTtlHours: 12, minPasswordLength: 10 })).toEqual([]);
    expect(fields(validateSecurityPolicy({ sessionTtlHours: 0, minPasswordLength: 7 }))).toEqual(["session_ttl_hours", "min_password_length"]);
    expect(fields(validateSecurityPolicy({ sessionTtlHours: 721, minPasswordLength: 129 }))).toHaveLength(2);
    expect(fields(validateSecurityPolicy({ sessionTtlHours: 1.5, minPasswordLength: 8 }))).toEqual(["session_ttl_hours"]);
  });

  it("protects the billing owner and inactive members", () => {
    expect(canRemoveMember(member())).toBe(true);
    expect(canRemoveMember(member({ isBillingOwner: true }))).toBe(false);
    expect(canChangeRole(member())).toBe(true);
    expect(canChangeRole(member({ status: "suspended" }))).toBe(false);
    expect(canChangeRole(member({ isBillingOwner: true }))).toBe(false);
  });

  it("filters assignable roles and counts active seats", () => {
    const role = (code: string): OrgRole => ({ id: code, key: code, name: code, code, defaultSeatType: "full", isSystem: true, isDesktopAllowed: true, isPortalOnly: false });
    expect(assignableRoles([role("AO"), role("SA"), role("CP")]).map((r) => r.code)).toEqual(["AO", "CP"]);
    expect(seatCounts([member(), member({ seatType: "guest" }), member({ seatType: "light" }), member({ seatType: "full", status: "suspended" })])).toEqual({ full: 1, light: 1, guest: 1 });
  });

  it("invalid() throws a validation DomainError", () => {
    try {
      invalid([{ field: "x", code: "REQUIRED", message: "required" }]);
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      expect((e as DomainError).kind).toBe("validation");
      expect((e as DomainError).fieldMessages()).toEqual({ x: "required" });
    }
  });
});

describe("platform sub-roles (least privilege)", () => {
  it("normalizes sub-roles case-insensitively and rejects unknown ones", () => {
    expect(normalizeSubRole("PLATFORM_OWNER")).toBe("platform_owner");
    expect(normalizeSubRole("finance_manager")).toBe("finance_manager");
    expect(normalizeSubRole("root")).toBeNull();
    expect(normalizeSubRole(null)).toBeNull();
    expect(normalizeSubRole(undefined)).toBeNull();
  });

  it("maps every sub-role to its sections", () => {
    expect(platformSections("platform_owner")).toEqual([...PLATFORM_SECTIONS]);
    expect(platformSections(null)).toEqual(["dashboard"]);
    expect(platformSections("release_manager")).toEqual(["dashboard", "releases", "flags", "health"]);
    expect(platformSections("sales")).toEqual(["dashboard", "crm", "health"]);
    expect(platformSections("support_agent")).toEqual(["dashboard", "organizations", "devices", "health", "support"]);
    expect(platformSections("finance_manager")).toContain("refunds");
    expect(platformSections("finance_manager")).not.toContain("releases");
    expect(platformSections("analyst")).toEqual(["dashboard", "metrics", "health"]);
    expect(platformSections("content_moderator")).toEqual(["dashboard", "health", "support"]);
    expect(canSeeSection("support_agent", "refunds")).toBe(false);
    expect(canSeeSection("finance_manager", "coupons")).toBe(true);
  });
});

describe("platform rules", () => {
  const release: ReleaseInput = {
    version: "1.5.0",
    platform: "windows",
    channel: "stable",
    downloadUrl: "https://dl.example.cm/x.msix",
    sha256: "a".repeat(64),
    sizeBytes: 10,
    minSupportedVersion: "",
    changelogFr: "",
    changelogEn: "",
  };

  it("validates release manifests", () => {
    expect(validateRelease(release)).toEqual([]);
    expect(validateRelease({ ...release, platform: "linux", version: "2.0.0-beta.1", minSupportedVersion: "1.0.0" })).toEqual([]);
    expect(fields(validateRelease({ ...release, version: "v1", minSupportedVersion: "x", downloadUrl: "http://x", sha256: "zz", sizeBytes: 0 }))).toEqual([
      "version",
      "min_supported_version",
      "download_url",
      "sha256",
      "size_bytes",
    ]);
  });

  it("derives publish/revoke from the release state", () => {
    expect(canPublishRelease({ publishedAt: null, revokedAt: null })).toBe(true);
    expect(canPublishRelease({ publishedAt: "x", revokedAt: null })).toBe(false);
    expect(canRevokeRelease({ publishedAt: "x", revokedAt: null })).toBe(true);
    expect(canRevokeRelease({ publishedAt: "x", revokedAt: "y" })).toBe(false);
    expect(canRevokeRelease({ publishedAt: null, revokedAt: null })).toBe(false);
  });

  it("validates coupons", () => {
    expect(validateCoupon({ code: "BATIR2026", kind: "PROMO", description: "", percentOff: "20" })).toEqual([]);
    expect(validateCoupon({ code: "FREE30", kind: "PROMO", description: "", freeDays: 30, maxRedemptions: 5 })).toEqual([]);
    expect(fields(validateCoupon({ code: "a", kind: "PROMO", description: "" }))).toEqual(["code", "percent_off"]);
    expect(fields(validateCoupon({ code: "OKAY", kind: "PROMO", description: "", percentOff: "150" }))).toEqual(["percent_off"]);
    expect(fields(validateCoupon({ code: "OKAY", kind: "PROMO", description: "", freeDays: -1, maxRedemptions: 0 }))).toEqual(["free_days", "max_redemptions"]);
  });

  it("validates overrides and kill switches", () => {
    expect(validateOverride({ organizationId: "o", featureId: "M1-10", reason: "Pilote commercial validé" })).toEqual([]);
    expect(fields(validateOverride({ organizationId: "", reason: "court" }))).toEqual(["organization", "feature_id", "reason"]);
    expect(validateKillSwitch({ provider: "CAMPAY", reason: "Incident fournisseur" })).toEqual([]);
    expect(fields(validateKillSwitch({ reason: "x" }))).toEqual(["provider", "reason"]);
  });

  it("applies the four-eyes rule on refunds", () => {
    const r = { status: "pending_second_approval", requestedBy: "u-other" } as Refund;
    expect(canSecondApprove(r, "u-sa")).toBe(true);
    expect(canSecondApprove(r, "u-other")).toBe(false);
    expect(canSecondApprove({ ...r, status: "processing" }, "u-sa")).toBe(false);
    expect(needsManualCompletion({ ...r, status: "manual_required" })).toBe(true);
    expect(needsManualCompletion(r)).toBe(false);
  });

  it("validates decimal amounts", () => {
    expect(validateAmount("890000")).toBe(true);
    expect(validateAmount("10.50")).toBe(true);
    expect(validateAmount("0")).toBe(false);
    expect(validateAmount("1.234")).toBe(false);
    expect(validateAmount("abc")).toBe(false);
  });
});
