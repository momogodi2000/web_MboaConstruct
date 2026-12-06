import { type PlatformRepository } from "@/domain/platform/ports";
import {
  type Backup,
  type ConsoleTransaction,
  type Coupon,
  type CouponInput,
  type DeletionRequest,
  type EntitlementOverride,
  type FeatureAvailabilityInput,
  type HealthReport,
  type KillSwitchInput,
  type OverrideInput,
  type PaymentKillSwitch,
  type Proforma,
  type Refund,
  type Release,
  type ReleaseInput,
} from "@/domain/platform/types";
import { type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call, callLoose } from "../api/client";
import { type components } from "../api/schema.generated";
import { num, numOrNull, str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];

const listQuery = (q: PageQuery) => ({ page: q.page, page_size: q.pageSize, search: q.search });

const toTransaction = (t: S["ConsoleTransaction"]): ConsoleTransaction => ({
  id: t.id,
  amount: { amount: t.amount, currency: t.currency },
  status: str(t.status),
  method: str(t.payment_method),
  provider: str(t.provider),
  organizationName: str(t.organization_name),
  reference: str(t.invoice_reference),
  refunded: str(t.refunded_amount, "0"),
  isReconciled: t.is_reconciled,
  failureReason: str(t.failure_reason),
  initiatedAt: t.initiated_at,
});

const toRefund = (r: S["Refund"]): Refund => ({
  id: r.id,
  paymentId: r.payment,
  provider: r.provider,
  amount: { amount: r.amount, currency: r.currency },
  reason: r.reason,
  status: r.status,
  requiresSecondApproval: r.requires_second_approval,
  requestedBy: r.requested_by ?? null,
  secondApprovedAt: r.second_approved_at ?? null,
  completedAt: r.completed_at ?? null,
  createdAt: r.created_at,
});

const toRelease = (r: S["ReleaseManifest"]): Release => ({
  id: r.id,
  version: r.version,
  platform: r.platform,
  channel: r.channel ?? "stable",
  downloadUrl: r.download_url,
  sha256: r.sha256,
  sizeBytes: r.size_bytes,
  minSupportedVersion: str(r.min_supported_version),
  changelogFr: str(r.changelog_fr),
  changelogEn: str(r.changelog_en),
  signed: !!r.signature,
  publishedAt: r.published_at ?? null,
  revokedAt: r.revoked_at ?? null,
  createdAt: r.created_at,
});

const toCoupon = (c: S["Coupon"]): Coupon => ({
  id: c.id,
  code: c.code,
  kind: c.kind ?? "PROMO",
  description: str(c.description),
  percentOff: strOrNull(c.percent_off),
  freeDays: numOrNull(c.free_days),
  durationMonths: numOrNull(c.duration_months),
  maxRedemptions: numOrNull(c.max_redemptions),
  redeemedCount: c.redeemed_count,
  validUntil: c.valid_until ?? null,
  isActive: c.is_active ?? true,
});

const toSwitch = (k: S["KillSwitch"]): PaymentKillSwitch => ({
  id: k.id,
  provider: str(k.provider),
  method: str(k.method),
  country: str(k.country),
  organizationId: k.organization ?? null,
  isActive: k.is_active ?? true,
  reason: k.reason,
  expiresAt: k.expires_at ?? null,
  createdAt: k.created_at,
});

const toOverride = (o: S["OrganizationOverride"]): EntitlementOverride => ({
  id: o.id,
  organizationId: o.organization,
  featureId: str(o.feature_id),
  metricKey: str(o.metric_key),
  grantAccess: o.grant_access ?? null,
  limitOverride: numOrNull(o.limit_override),
  reason: o.reason,
  expiresAt: o.expires_at ?? null,
  isActive: o.is_active ?? true,
  createdAt: o.created_at,
});

const toDeletion = (d: S["DeletionRequest"]): DeletionRequest => ({
  id: d.id,
  userId: d.user,
  reason: d.reason,
  status: d.status,
  requestedAt: d.requested_at,
  resolvedAt: d.resolved_at ?? null,
  resolutionNote: d.resolution_note,
});

const toBackup = (b: S["DatabaseBackup"]): Backup => ({
  id: b.id,
  kind: b.kind,
  status: b.status,
  databaseName: b.database_name,
  sizeBytes: b.size_bytes_compressed,
  isEncrypted: b.is_encrypted,
  checksum: b.checksum_sha256,
  finishedAt: b.finished_at ?? null,
  errorMessage: b.error_message,
  createdAt: b.created_at,
});

const toProforma = (p: S["ProformaInvoice"]): Proforma => ({
  id: p.id,
  number: p.number,
  organizationId: p.organization,
  planCode: p.plan_code,
  amount: { amount: p.amount, currency: p.currency },
  method: str(p.method),
  status: p.status,
  billingName: p.billing_name,
  validUntil: p.valid_until,
  amountReceived: p.amount_received ?? null,
});

export class HttpPlatformRepository implements PlatformRepository {
  constructor(private readonly api: ApiClient) {}

  async organizations(q: PageQuery) {
    const raw = await call(this.api.GET("/api/v1/organizations/", { params: { query: listQuery(q) } }));
    return toPage(raw, (o) => ({ id: o.id, name: o.name, slug: o.slug, country: str(o.country), currency: str(o.currency), isActive: o.is_active, createdAt: o.created_at }));
  }

  async transactions(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/payments/platform/transactions/", { params: { query: listQuery(q) } })), toTransaction);
  }

  async refunds(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/payments/refunds/", { params: { query: listQuery(q) } })), toRefund);
  }

  async secondApproveRefund(id: string) {
    return toRefund(await call(this.api.POST("/api/v1/payments/refunds/{id}/second-approve/", { params: { path: { id } } })));
  }

  async completeRefund(id: string, providerRefundId: string) {
    return toRefund(await call(this.api.POST("/api/v1/payments/refunds/{id}/complete/", { params: { path: { id } }, body: { provider_refund_id: providerRefundId } })));
  }

  async proformas(q: PageQuery & { status?: string }) {
    const raw = await call(this.api.GET("/api/v1/platform/proformas/", { params: { query: { ...listQuery(q), status: q.status } } }));
    return toPage(raw, toProforma);
  }

  async validateProforma(id: string, amountReceived: string) {
    return toProforma(await call(this.api.POST("/api/v1/platform/proformas/{id}/validate/", { params: { path: { id } }, body: { amount_received: amountReceived } })));
  }

  async rejectProforma(id: string, reason: string) {
    return toProforma(await call(this.api.POST("/api/v1/platform/proformas/{id}/reject/", { params: { path: { id } }, body: { reason } })));
  }

  async coupons(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/platform/coupons/", { params: { query: listQuery(q) } })), toCoupon);
  }

  async createCoupon(i: CouponInput) {
    const body: S["CouponRequest"] = {
      code: i.code,
      kind: i.kind,
      description: i.description,
      percent_off: i.percentOff || undefined,
      free_days: i.freeDays,
      duration_months: i.durationMonths,
      max_redemptions: i.maxRedemptions,
      valid_until: i.validUntil || undefined,
    };
    return toCoupon(await call(this.api.POST("/api/v1/platform/coupons/", { body })));
  }

  async setCouponActive(id: string, active: boolean) {
    return toCoupon(await call(this.api.PATCH("/api/v1/platform/coupons/{id}/", { params: { path: { id } }, body: { is_active: active } })));
  }

  async killSwitches(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/payments/platform/kill-switches/", { params: { query: listQuery(q) } })), toSwitch);
  }

  async createKillSwitch(i: KillSwitchInput) {
    const body: S["KillSwitchRequest"] = { provider: i.provider || undefined, method: i.method || undefined, country: i.country || undefined, reason: i.reason, expires_at: i.expiresAt || undefined, is_active: true };
    return toSwitch(await call(this.api.POST("/api/v1/payments/platform/kill-switches/", { body })));
  }

  async setKillSwitchActive(id: string, active: boolean) {
    return toSwitch(await call(this.api.PATCH("/api/v1/payments/platform/kill-switches/{id}/", { params: { path: { id } }, body: { is_active: active } })));
  }

  async releases(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/platform/releases/", { params: { query: listQuery(q) } })), toRelease);
  }

  async createRelease(r: ReleaseInput) {
    const body: S["ReleaseManifestRequest"] = {
      version: r.version,
      platform: r.platform,
      channel: r.channel,
      download_url: r.downloadUrl,
      sha256: r.sha256,
      size_bytes: r.sizeBytes,
      min_supported_version: r.minSupportedVersion || undefined,
      changelog_fr: r.changelogFr,
      changelog_en: r.changelogEn,
    };
    return toRelease(await call(this.api.POST("/api/v1/platform/releases/", { body })));
  }

  async publishRelease(id: string) {
    return toRelease(await call(this.api.POST("/api/v1/platform/releases/{id}/publish/", { params: { path: { id } } })));
  }

  async revokeRelease(id: string) {
    return toRelease(await call(this.api.POST("/api/v1/platform/releases/{id}/revoke/", { params: { path: { id } } })));
  }

  async setFeatureAvailability(featureId: string, i: FeatureAvailabilityInput) {
    await callLoose(
      this.api.PATCH("/api/v1/platform/features/{feature_id}/availability/", {
        params: { path: { feature_id: featureId } },
        body: { temporarily_unavailable: i.temporarilyUnavailable, note_fr: i.noteFr, note_en: i.noteEn },
      }),
    );
  }

  async overrides(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/platform/entitlement-overrides/", { params: { query: listQuery(q) } })), toOverride);
  }

  async createOverride(i: OverrideInput) {
    const body: S["OrganizationOverrideRequest"] = {
      organization: i.organizationId,
      feature_id: i.featureId || undefined,
      metric_key: i.metricKey || undefined,
      grant_access: i.grantAccess,
      limit_override: i.limitOverride,
      reason: i.reason,
      expires_at: i.expiresAt || undefined,
      is_active: true,
    };
    return toOverride(await call(this.api.POST("/api/v1/platform/entitlement-overrides/", { body })));
  }

  async deleteOverride(id: string) {
    await call(this.api.DELETE("/api/v1/platform/entitlement-overrides/{id}/", { params: { path: { id } } }));
  }

  async revokeDevice(id: string, reason: string) {
    await call(this.api.POST("/api/v1/platform/licensing/devices/{id}/revoke/", { params: { path: { id } }, body: { reason } }));
  }

  async deletionRequests(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/account/platform/deletion-requests/", { params: { query: listQuery(q) } })), toDeletion);
  }

  async resolveDeletion(id: string, status: "completed" | "rejected", note: string) {
    return toDeletion(await call(this.api.POST("/api/v1/account/platform/deletion-requests/{id}/resolve/", { params: { path: { id } }, body: { status, note } })));
  }

  async backups(q: PageQuery) {
    return toPage(await call(this.api.GET("/api/v1/backups/", { params: { query: listQuery(q) } })), toBackup);
  }

  backupStatus() {
    return callLoose(this.api.GET("/api/v1/backups/status/"));
  }

  async startBackup() {
    return toBackup(await call(this.api.POST("/api/v1/backups/")));
  }

  async health(): Promise<HealthReport> {
    try {
      const body = await callLoose(this.api.GET("/api/health/ready/"));
      return { ready: true, checks: flatten(body) };
    } catch (e) {
      return { ready: false, checks: { error: e instanceof Error ? e.message : String(e) } };
    }
  }

  paymentsHealth() {
    return callLoose(this.api.GET("/api/v1/payments/platform/health/"));
  }
}

/** Untyped health bodies → flat "key: value" strings for display. */
function flatten(body: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) Object.assign(out, flatten(v as Record<string, unknown>, key));
    else out[key] = typeof v === "number" ? String(num(v)) : str(v);
  }
  return out;
}
