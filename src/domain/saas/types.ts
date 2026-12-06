import { type Money } from "../shared/money";

/** Super Admin SaaS operations (Wave 5): CRM, financial metrics, feature flags. Planned contract. */

export type LeadStage = "NEW" | "CONTACTED" | "DEMO" | "PROPOSAL" | "WON" | "LOST";

export interface Lead {
  readonly id: string;
  readonly company: string;
  readonly contactName: string;
  readonly email: string;
  readonly phone: string;
  readonly country: string;
  readonly source: string;
  readonly stage: LeadStage;
  /** Marketing e-mails and messages only with recorded consent; sales follow-up on request is separate. */
  readonly marketingConsent: boolean;
  readonly consentRecordedAt: string | null;
  readonly ownerName: string | null;
  readonly organizationId: string | null;
  readonly notes: string;
  readonly updatedAt: string;
  readonly version: number;
}

export interface LeadInput {
  readonly company: string;
  readonly contactName: string;
  readonly email: string;
  readonly phone: string;
  readonly country: string;
  readonly source: string;
  readonly marketingConsent: boolean;
  readonly notes: string;
}

export interface MetricLine {
  readonly key: string;
  readonly label: string;
  readonly subscriptions: number;
  readonly mrr: Money;
}

/** Figures as the server computes them; the web formats, never recomputes. */
export interface FinancialMetrics {
  readonly period: string;
  readonly currency: string;
  readonly asOf: string;
  readonly mrr: Money;
  readonly arr: Money;
  readonly activeSubscriptions: number;
  readonly trialing: number;
  readonly pastDue: number;
  readonly churnRate: string | null;
  readonly arpa: Money;
  readonly collected: Money;
  readonly failedPayments: number;
  readonly byPlan: readonly MetricLine[];
  readonly byCountry: readonly MetricLine[];
}

export type MetricsPeriod = "30d" | "90d" | "12m";

export type ReleaseStage = "INTERNAL" | "SELECTED" | "PROGRESSIVE" | "GENERAL" | "KILLED";

export interface FeatureFlag {
  readonly id: string;
  readonly key: string;
  readonly description: string;
  readonly featureId: string | null;
  readonly stage: ReleaseStage;
  readonly rolloutPercent: number | null;
  readonly organizations: readonly { readonly id: string; readonly name: string }[];
  readonly updatedAt: string;
  readonly updatedByName: string | null;
  readonly version: number;
}

export interface FlagChange {
  readonly stage: ReleaseStage;
  readonly rolloutPercent: string;
  readonly organizationIds: readonly string[];
  readonly reason: string;
}
