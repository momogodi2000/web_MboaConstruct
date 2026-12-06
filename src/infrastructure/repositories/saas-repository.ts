import { type SaasRepository } from "@/domain/saas/ports";
import { type FeatureFlag, type FinancialMetrics, type FlagChange, type Lead, type LeadInput, type LeadStage, type MetricLine, type ReleaseStage } from "@/domain/saas/types";
import { type Money } from "@/domain/shared/money";
import { type PageQuery } from "@/domain/shared/page";
import { type ApiClient } from "../api/client";
import { planned } from "../api/planned";
import { arr, bool, num, numOrNull, obj, str, strOrNull, toPage } from "./mappers";

type Raw = Record<string, unknown>;
type RawPage = { count: number; next?: string | null; previous?: string | null; results: Raw[] } | Raw[];

const money = (amount: unknown, currency: string): Money => ({ amount: str(amount, "0"), currency });

const toLead = (r: Raw): Lead => ({
  id: str(r.id),
  company: str(r.company),
  contactName: str(r.contact_name),
  email: str(r.email),
  phone: str(r.phone),
  country: str(r.country),
  source: str(r.source),
  stage: str(r.stage, "NEW") as LeadStage,
  marketingConsent: bool(r.marketing_consent),
  consentRecordedAt: strOrNull(r.consent_recorded_at),
  ownerName: strOrNull(obj(r.owner).name),
  organizationId: strOrNull(r.organization),
  notes: str(r.notes),
  updatedAt: str(r.updated_at),
  version: num(r.version, 1),
});

const toLine = (currency: string) => (r: unknown): MetricLine => {
  const x = obj(r);
  return { key: str(x.key), label: str(x.label), subscriptions: num(x.subscriptions), mrr: money(x.mrr, currency) };
};

const toMetrics = (r: Raw): FinancialMetrics => {
  const currency = str(r.currency, "XAF");
  return {
    period: str(r.period),
    currency,
    asOf: str(r.as_of),
    mrr: money(r.mrr, currency),
    arr: money(r.arr, currency),
    activeSubscriptions: num(r.active_subscriptions),
    trialing: num(r.trialing),
    pastDue: num(r.past_due),
    churnRate: strOrNull(r.churn_rate),
    arpa: money(r.arpa, currency),
    collected: money(r.collected, currency),
    failedPayments: num(r.failed_payments),
    byPlan: arr(r.by_plan).map(toLine(currency)),
    byCountry: arr(r.by_country).map(toLine(currency)),
  };
};

const toFlag = (r: Raw): FeatureFlag => ({
  id: str(r.id),
  key: str(r.key),
  description: str(r.description),
  featureId: strOrNull(r.feature_id),
  stage: str(r.stage, "INTERNAL") as ReleaseStage,
  rolloutPercent: numOrNull(r.rollout_percent),
  organizations: arr(r.organizations).map((o) => ({ id: str(obj(o).id), name: str(obj(o).name) })),
  updatedAt: str(r.updated_at),
  updatedByName: strOrNull(obj(r.updated_by).name),
  version: num(r.version, 1),
});

/** All planned (Wave 5 backend): see src/infrastructure/api/planned.ts. */
export class HttpSaasRepository implements SaasRepository {
  constructor(private readonly api: ApiClient) {}
  async leads(q: PageQuery & { stage?: LeadStage; search?: string }) {
    return toPage((await planned(this.api, "GET /api/v1/platform/crm/leads/", { query: { page: q.page, page_size: q.pageSize, stage: q.stage, search: q.search } })) as RawPage, (r) => toLead(obj(r)));
  }
  async createLead(i: LeadInput) {
    const body = { company: i.company, contact_name: i.contactName, email: i.email, phone: i.phone, country: i.country, source: i.source, marketing_consent: i.marketingConsent, notes: i.notes };
    return toLead(obj(await planned(this.api, "POST /api/v1/platform/crm/leads/", { body })));
  }
  async moveLead(lead: Lead, stage: LeadStage, note: string) {
    return toLead(obj(await planned(this.api, "POST /api/v1/platform/crm/leads/{id}/stage/", { path: { id: lead.id }, body: { stage, note, version: lead.version } })));
  }
  async metrics(period: string) {
    return toMetrics(obj(await planned(this.api, "GET /api/v1/platform/metrics/financial/", { query: { period } })));
  }
  async flags() {
    return arr(await planned(this.api, "GET /api/v1/platform/feature-flags/")).map((r) => toFlag(obj(r)));
  }
  async changeFlag(flag: FeatureFlag, c: FlagChange) {
    const body = {
      stage: c.stage,
      rollout_percent: c.stage === "PROGRESSIVE" ? Number(c.rolloutPercent) : null,
      organizations: c.stage === "SELECTED" ? [...c.organizationIds] : [],
      reason: c.reason,
      version: flag.version,
    };
    return toFlag(obj(await planned(this.api, "PATCH /api/v1/platform/feature-flags/{id}/", { path: { id: flag.id }, body })));
  }
}
