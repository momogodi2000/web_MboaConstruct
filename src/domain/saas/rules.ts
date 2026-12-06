import { type FieldError } from "../shared/errors";
import { type FeatureFlag, type FlagChange, type Lead, type LeadInput, type LeadStage, type MetricsPeriod, type ReleaseStage } from "./types";

export const LEAD_STAGES: readonly LeadStage[] = ["NEW", "CONTACTED", "DEMO", "PROPOSAL", "WON", "LOST"];
export const METRICS_PERIODS: readonly MetricsPeriod[] = ["30d", "90d", "12m"];
export const RELEASE_STAGES: readonly ReleaseStage[] = ["INTERNAL", "SELECTED", "PROGRESSIVE", "GENERAL", "KILLED"];

const fe = (field: string, code: string): FieldError => ({ field, code, message: code });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[\d\s]{8,20}$/;

export function validateLead(i: LeadInput): FieldError[] {
  const e: FieldError[] = [];
  if (i.company.trim().length < 2) e.push(fe("company", "required"));
  else if (i.company.trim().length > 200) e.push(fe("company", "too_long"));
  if (i.contactName.trim().length < 2) e.push(fe("contact_name", "required"));
  if (!i.email.trim() && !i.phone.trim()) e.push(fe("email", "contact_required"));
  if (i.email.trim() && !EMAIL.test(i.email.trim())) e.push(fe("email", "invalid_email"));
  if (i.phone.trim() && !PHONE.test(i.phone.trim())) e.push(fe("phone", "invalid"));
  if (!/^[A-Z]{2}$/.test(i.country.trim().toUpperCase())) e.push(fe("country", "invalid"));
  if (!i.source.trim()) e.push(fe("source", "required"));
  if (i.notes.length > 2000) e.push(fe("notes", "too_long"));
  return e;
}

/** Stages move forward one at a time, or to LOST from any open stage; WON and LOST are final. */
export function nextStages(l: Lead): LeadStage[] {
  if (l.stage === "WON" || l.stage === "LOST") return [];
  const i = LEAD_STAGES.indexOf(l.stage);
  const next = LEAD_STAGES[i + 1];
  return next && next !== "LOST" ? [next, "LOST"] : ["LOST"];
}

/** Marketing contact (campaigns, newsletters) only with recorded consent. */
export const canMarket = (l: Lead) => l.marketingConsent && !!l.consentRecordedAt;

/**
 * Stage change rules:
 * - progressive needs 1–99 % (0 is "internal", 100 is "general availability");
 * - selected customers need at least one organization;
 * - the kill switch and any step back need a written reason (audit trail).
 */
export function validateFlagChange(flag: FeatureFlag, c: FlagChange): FieldError[] {
  const e: FieldError[] = [];
  if (c.stage === "PROGRESSIVE") {
    const p = c.rolloutPercent.trim();
    if (!/^\d{1,2}$/.test(p) || Number(p) < 1) e.push(fe("rollout_percent", "invalid"));
  }
  if (c.stage === "SELECTED" && c.organizationIds.length === 0) e.push(fe("organizations", "required"));
  const back = RELEASE_STAGES.indexOf(c.stage) < RELEASE_STAGES.indexOf(flag.stage);
  if ((c.stage === "KILLED" || back) && c.reason.trim().length < 10) e.push(fe("reason", "required"));
  if (c.stage === flag.stage && c.stage !== "PROGRESSIVE" && c.stage !== "SELECTED") e.push(fe("stage", "unchanged"));
  return e;
}

/** Share of customers that see the feature, as the stage implies (display only). */
export function exposure(flag: FeatureFlag): "none" | "some" | "percent" | "all" {
  switch (flag.stage) {
    case "GENERAL":
      return "all";
    case "PROGRESSIVE":
      return "percent";
    case "SELECTED":
      return "some";
    default:
      return "none";
  }
}
