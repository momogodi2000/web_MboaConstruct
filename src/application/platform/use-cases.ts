import { type PlatformRepository } from "@/domain/platform/ports";
import { validateAmount, validateCoupon, validateKillSwitch, validateOverride, validateRelease } from "@/domain/platform/rules";
import { type CouponInput, type FeatureAvailabilityInput, type KillSwitchInput, type OverrideInput, type ReleaseInput } from "@/domain/platform/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;
const q = (page: number, search = "") => ({ page, pageSize: PAGE, search: search.trim() || undefined });

export function platformUseCases(repo: PlatformRepository) {
  return {
    organizations: (page: number, search = "") => repo.organizations(q(page, search)),
    transactions: (page: number, search = "") => repo.transactions(q(page, search)),
    refunds: (page: number) => repo.refunds(q(page)),
    secondApproveRefund: (id: string) => repo.secondApproveRefund(id),
    async completeRefund(id: string, providerRefundId: string) {
      if (!providerRefundId.trim()) invalid([{ field: "provider_refund_id", code: "REQUIRED", message: "required" }]);
      return repo.completeRefund(id, providerRefundId.trim());
    },
    proformas: (page: number, status = "") => repo.proformas({ ...q(page), status: status || undefined }),
    async validateProforma(id: string, amountReceived: string) {
      if (!validateAmount(amountReceived)) invalid([{ field: "amount_received", code: "INVALID", message: "invalid_amount" }]);
      return repo.validateProforma(id, amountReceived);
    },
    async rejectProforma(id: string, reason: string) {
      if (reason.trim().length < 10) invalid([{ field: "reason", code: "TOO_SHORT", message: "reason_min" }]);
      return repo.rejectProforma(id, reason.trim());
    },
    coupons: (page: number) => repo.coupons(q(page)),
    async createCoupon(input: CouponInput) {
      const normalized = { ...input, code: input.code.trim().toUpperCase() };
      const errors = validateCoupon(normalized);
      if (errors.length) invalid(errors);
      return repo.createCoupon(normalized);
    },
    setCouponActive: (id: string, active: boolean) => repo.setCouponActive(id, active),
    killSwitches: (page: number) => repo.killSwitches(q(page)),
    async createKillSwitch(input: KillSwitchInput) {
      const errors = validateKillSwitch(input);
      if (errors.length) invalid(errors);
      return repo.createKillSwitch(input);
    },
    setKillSwitchActive: (id: string, active: boolean) => repo.setKillSwitchActive(id, active),
    releases: (page: number) => repo.releases(q(page)),
    async createRelease(input: ReleaseInput) {
      const normalized = { ...input, sha256: input.sha256.trim().toLowerCase(), version: input.version.trim() };
      const errors = validateRelease(normalized);
      if (errors.length) invalid(errors);
      return repo.createRelease(normalized);
    },
    publishRelease: (id: string) => repo.publishRelease(id),
    revokeRelease: (id: string) => repo.revokeRelease(id),
    async setFeatureAvailability(featureId: string, input: FeatureAvailabilityInput) {
      if (input.temporarilyUnavailable && !input.noteFr.trim()) invalid([{ field: "note_fr", code: "REQUIRED", message: "required" }]);
      return repo.setFeatureAvailability(featureId, input);
    },
    overrides: (page: number) => repo.overrides(q(page)),
    async createOverride(input: OverrideInput) {
      const errors = validateOverride(input);
      if (errors.length) invalid(errors);
      return repo.createOverride(input);
    },
    deleteOverride: (id: string) => repo.deleteOverride(id),
    async revokeDevice(id: string, reason: string) {
      if (!/^[0-9a-f-]{36}$/i.test(id.trim())) invalid([{ field: "device", code: "INVALID", message: "invalid_uuid" }]);
      if (reason.trim().length < 10) invalid([{ field: "reason", code: "TOO_SHORT", message: "reason_min" }]);
      return repo.revokeDevice(id.trim(), reason.trim());
    },
    deletionRequests: (page: number) => repo.deletionRequests(q(page)),
    async resolveDeletion(id: string, status: "completed" | "rejected", note: string) {
      if (status === "rejected" && note.trim().length < 10) invalid([{ field: "note", code: "TOO_SHORT", message: "reason_min" }]);
      return repo.resolveDeletion(id, status, note.trim());
    },
    backups: (page: number) => repo.backups(q(page)),
    backupStatus: () => repo.backupStatus(),
    startBackup: () => repo.startBackup(),
    health: () => repo.health(),
    paymentsHealth: () => repo.paymentsHealth(),
  };
}

export type PlatformUseCases = ReturnType<typeof platformUseCases>;
