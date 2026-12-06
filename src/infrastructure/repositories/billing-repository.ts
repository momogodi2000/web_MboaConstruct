import { type BillingRepository, type CheckoutRequest } from "@/domain/billing/ports";
import {
  type CheckoutStart,
  type DesktopDevice,
  type PaymentRecord,
  type SubscriptionDetail,
  type SubscriptionInvoice,
  type UsageMeter,
} from "@/domain/billing/types";
import { isDomainError } from "@/domain/shared/errors";
import { type Page, type PageQuery } from "@/domain/shared/page";
import { type ApiClient, call, callLoose } from "../api/client";
import { type components } from "../api/schema.generated";
import { str, strOrNull, toPage } from "./mappers";

type S = components["schemas"];

const toDevice = (d: S["LicenseDevice"]): DesktopDevice => ({
  id: d.id,
  userEmail: d.user_email,
  label: d.label,
  platform: d.platform,
  appVersion: d.app_version,
  lastSeenAt: d.last_seen_at ?? null,
  isActive: d.is_active,
  revokedAt: d.revoked_at ?? null,
});

export const toPayment = (p: S["PaymentTransaction"]): PaymentRecord => ({
  id: p.id,
  amount: { amount: p.amount, currency: p.currency },
  status: str(p.status),
  method: str(p.payment_method),
  provider: str(p.provider),
  reference: p.invoice_reference,
  initiatedAt: p.initiated_at,
  completedAt: p.completed_at ?? null,
});

const toSubscription = (s: S["Subscription"]): SubscriptionDetail => ({
  id: s.id,
  planCode: s.plan.code,
  planName: s.plan.name,
  status: s.status ?? "ACTIVE",
  billingCycle: s.billing_cycle ?? "MONTHLY",
  trialEndsAt: s.trial_ends_at ?? null,
  currentPeriodStart: s.current_period_start,
  currentPeriodEnd: strOrNull(s.current_period_end),
  scheduledPlanCode: strOrNull(s.scheduled_plan_code),
  scheduledAt: strOrNull(s.scheduled_at),
  cancelledAt: strOrNull(s.cancelled_at),
  cancellationReason: str(s.cancellation_reason),
  gracePeriodEndsAt: strOrNull(s.grace_period_ends_at),
  readOnlyEndsAt: strOrNull(s.read_only_ends_at),
});

export class HttpBillingRepository implements BillingRepository {
  constructor(private readonly api: ApiClient) {}

  async subscription(orgId: string): Promise<SubscriptionDetail | null> {
    try {
      return toSubscription(await call(this.api.GET("/api/v1/organizations/{org_id}/subscription/", { params: { path: { org_id: orgId } } })));
    } catch (e) {
      if (isDomainError(e) && e.kind === "not_found") return null;
      throw e;
    }
  }

  async invoices(orgId: string, query: PageQuery): Promise<Page<SubscriptionInvoice>> {
    const raw = await call(
      this.api.GET("/api/v1/organizations/{org_id}/invoices/", {
        params: { path: { org_id: orgId }, query: { page: query.page, page_size: query.pageSize } },
      }),
    );
    return toPage(raw, (i) => ({
      id: i.id,
      number: i.invoice_number,
      planName: i.plan_name,
      total: { amount: i.amount, currency: i.currency },
      status: str(i.status),
      dueDate: i.due_date,
      paidAt: i.paid_at ?? null,
      periodStart: i.period_start,
      periodEnd: i.period_end,
    }));
  }

  async usage(orgId: string): Promise<UsageMeter[]> {
    const raw = await call(
      this.api.GET("/api/v1/organizations/{org_id}/entitlements/", { params: { path: { org_id: orgId }, query: { page_size: 100 } } }),
    );
    return toPage(raw, (e) => ({ id: e.id, resource: e.resource_type, limit: e.limit_value, used: e.current_usage ?? 0 })).items.slice();
  }

  async devices(orgId: string): Promise<DesktopDevice[]> {
    const rows = await call(this.api.GET("/api/v1/organizations/{org_id}/licensing/devices/", { params: { path: { org_id: orgId } } }));
    return rows.map(toDevice);
  }

  async revokeDevice(orgId: string, deviceId: string, reason: string): Promise<DesktopDevice> {
    return toDevice(
      await call(
        this.api.POST("/api/v1/organizations/{org_id}/licensing/devices/{id}/revoke/", {
          params: { path: { org_id: orgId, id: deviceId } },
          body: { reason },
        }),
      ),
    );
  }

  async payments(query: PageQuery): Promise<Page<PaymentRecord>> {
    const raw = await call(this.api.GET("/api/v1/payments/", { params: { query: { page: query.page, page_size: query.pageSize } } }));
    return toPage(raw, toPayment);
  }

  async quote(orgId: string, planCode: string, billingCycle: "MONTHLY" | "YEARLY"): Promise<Record<string, unknown>> {
    return callLoose(
      this.api.POST("/api/v1/organizations/{org_id}/subscription/quote/", {
        params: { path: { org_id: orgId } },
        body: { plan_code: planCode, billing_cycle: billingCycle, periods: 1 },
      }),
    );
  }

  async checkout(orgId: string, r: CheckoutRequest): Promise<CheckoutStart> {
    const res = await call(
      this.api.POST("/api/v1/organizations/{org_id}/subscription/checkout/", {
        params: { path: { org_id: orgId } },
        body: {
          plan_code: r.planCode,
          billing_cycle: r.billingCycle,
          method: r.method,
          phone: r.phone,
          country_code: r.countryCode,
          return_url: r.returnUrl,
          periods: 1,
        },
      }),
    );
    return { checkoutUrl: res.checkout_url, transactionId: res.payment_transaction_id ?? null };
  }

  async scheduleDowngrade(orgId: string, planCode: string, billingCycle: "MONTHLY" | "YEARLY"): Promise<void> {
    await call(this.api.POST("/api/v1/organizations/{org_id}/subscription/downgrade/", { params: { path: { org_id: orgId } }, body: { plan_code: planCode, billing_cycle: billingCycle } }));
  }

  async cancelDowngrade(orgId: string): Promise<void> {
    await call(this.api.DELETE("/api/v1/organizations/{org_id}/subscription/downgrade/", { params: { path: { org_id: orgId } } }));
  }

  async cancel(orgId: string, reason: string): Promise<SubscriptionDetail> {
    return toSubscription(await call(this.api.POST("/api/v1/organizations/{org_id}/subscription/cancel/", { params: { path: { org_id: orgId } }, body: { reason } })));
  }

  async verifyPayment(paymentId: string): Promise<PaymentRecord> {
    return toPayment(await call(this.api.POST("/api/v1/payments/{id}/verify/", { params: { path: { id: paymentId } } })));
  }
}
