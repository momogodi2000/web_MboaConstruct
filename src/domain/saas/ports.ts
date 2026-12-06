import { type Page, type PageQuery } from "../shared/page";
import { type FeatureFlag, type FinancialMetrics, type FlagChange, type Lead, type LeadInput, type LeadStage } from "./types";

export interface SaasRepository {
  leads(q: PageQuery & { stage?: LeadStage; search?: string }): Promise<Page<Lead>>;
  createLead(i: LeadInput): Promise<Lead>;
  moveLead(lead: Lead, stage: LeadStage, note: string): Promise<Lead>;
  metrics(period: string): Promise<FinancialMetrics>;
  flags(): Promise<FeatureFlag[]>;
  changeFlag(flag: FeatureFlag, c: FlagChange): Promise<FeatureFlag>;
}
