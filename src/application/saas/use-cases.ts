import { METRICS_PERIODS, nextStages, validateFlagChange, validateLead } from "@/domain/saas/rules";
import { type SaasRepository } from "@/domain/saas/ports";
import { type FeatureFlag, type FlagChange, type Lead, type LeadInput, type LeadStage, type MetricsPeriod } from "@/domain/saas/types";
import { invalid } from "@/domain/shared/errors";

const PAGE = 20;

/** Super Admin CRM (SALES sub-role), financial metrics and feature flags with release stages. */
export function saasUseCases(repo: SaasRepository) {
  return {
    leads: (page: number, stage?: LeadStage, search?: string) => repo.leads({ page, pageSize: PAGE, stage, search: search?.trim() || undefined }),
    async createLead(i: LeadInput) {
      const errors = validateLead(i);
      if (errors.length) invalid(errors);
      return repo.createLead({
        ...i,
        company: i.company.trim(),
        contactName: i.contactName.trim(),
        email: i.email.trim().toLowerCase(),
        phone: i.phone.replace(/\s+/g, ""),
        country: i.country.trim().toUpperCase(),
        source: i.source.trim(),
        notes: i.notes.trim(),
      });
    },
    async moveLead(lead: Lead, stage: LeadStage, note: string) {
      if (!nextStages(lead).includes(stage)) invalid([{ field: "stage", code: "not_allowed", message: "not_allowed" }]);
      if (stage === "LOST" && note.trim().length < 5) invalid([{ field: "note", code: "required", message: "required" }]);
      return repo.moveLead(lead, stage, note.trim());
    },
    metrics: (period: MetricsPeriod = "30d") => repo.metrics(METRICS_PERIODS.includes(period) ? period : "30d"),
    flags: () => repo.flags(),
    async changeFlag(flag: FeatureFlag, c: FlagChange) {
      const errors = validateFlagChange(flag, c);
      if (errors.length) invalid(errors);
      return repo.changeFlag(flag, { ...c, rolloutPercent: c.rolloutPercent.trim(), reason: c.reason.trim() });
    },
  };
}

export type SaasUseCases = ReturnType<typeof saasUseCases>;
