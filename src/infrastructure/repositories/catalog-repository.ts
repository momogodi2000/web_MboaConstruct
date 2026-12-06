import { type CatalogRepository } from "@/domain/catalog/ports";
import { type DesktopRelease, type Eula, type FeatureInfo, type LegalIdentity, type Plan, type ServiceHealth } from "@/domain/catalog/types";
import { type ApiClient, call, callLoose } from "../api/client";
import { type components } from "../api/schema.generated";
import { numOrNull, obj, str, strOrNull } from "./mappers";

type S = components["schemas"];

export const toPlan = (p: S["Plan"]): Plan => ({
  code: p.code,
  name: p.name,
  description: p.description ?? "",
  priceMonthly: p.price_monthly,
  priceYearly: p.price_yearly,
  currency: p.currency ?? "XAF",
  priceXofMonthly: p.price_xof_monthly ?? null,
  priceXofYearly: p.price_xof_yearly ?? null,
  trialDays: p.trial_days ?? null,
  maxProjects: p.max_projects ?? null,
  maxMembers: p.max_members ?? null,
  maxStorageGb: p.max_storage_gb ?? null,
  fullSeats: p.full_seats_included ?? null,
  lightSeats: p.light_seats_included ?? null,
  externalGuests: p.external_guests_included ?? null,
  offlineGraceDays: p.offline_grace_days ?? null,
  tierRank: p.tier_rank ?? 0,
  isRecommended: p.is_recommended ?? false,
  supportTier: p.support_tier ?? "",
});

export class HttpCatalogRepository implements CatalogRepository {
  constructor(private readonly api: ApiClient) {}

  async plans(): Promise<Plan[]> {
    const page = await call(this.api.GET("/api/v1/plans/", { params: { query: { page_size: 50 } } }));
    return page.results.map(toPlan);
  }

  async legalIdentity(): Promise<LegalIdentity> {
    const l = await call(this.api.GET("/api/v1/legal/identity/"));
    return {
      productName: l.product_name,
      productVersion: l.product_version,
      licensorName: l.licensor_name,
      builderName: l.builder_name,
      supervisorName: l.supervisor_name,
      copyrightHolder: l.copyright_holder,
      supportEmail: l.support_email,
      legalEmail: l.legal_email,
      privacyEmail: l.privacy_email,
      websiteUrl: l.website_url,
      builtByCreditFr: l.built_by_credit_fr,
      builtByCreditEn: l.built_by_credit_en,
      currentEulaVersion: l.current_eula_version,
      currentTermsVersion: l.current_terms_version,
      currentPrivacyVersion: l.current_privacy_version,
    };
  }

  async currentEula(): Promise<Eula> {
    const e = await call(this.api.GET("/api/v1/legal/eula/current/"));
    return {
      version: e.version,
      titleFr: e.title_fr,
      titleEn: e.title_en,
      bodyFr: e.body_fr,
      bodyEn: e.body_en,
      publishedAt: e.published_at,
      requiresLegalReview: e.requires_legal_review,
    };
  }

  /**
   * GET /releases/latest/ has no response schema (gap G-03). The backend answers
   * {manifest: {version, platform, url, sha256, size, changelog: {fr, en}, published_at},
   *  signature, key_id, revoked_versions}, or 404 when nothing is published.
   */
  async latestRelease(platform: "windows" | "linux"): Promise<DesktopRelease> {
    const raw = await callLoose(this.api.GET("/api/v1/releases/latest/", { params: { query: { platform } } }));
    const m = obj(raw.manifest);
    const changelog = obj(m.changelog);
    return {
      platform,
      version: strOrNull(m.version),
      downloadUrl: strOrNull(m.url),
      sha256: strOrNull(m.sha256),
      publishedAt: strOrNull(m.published_at),
      notes: strOrNull(changelog.fr) || strOrNull(changelog.en) ? `${str(changelog.fr)}
${str(changelog.en)}`.trim() : null,
      notesFr: strOrNull(changelog.fr),
      notesEn: strOrNull(changelog.en),
      sizeBytes: numOrNull(m.size),
    };
  }

  async health(): Promise<ServiceHealth> {
    const h = await call(this.api.GET("/api/health/ready/"));
    const checks: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(obj(h.checks))) checks[k] = v === true;
    return { status: str(h.status), checks };
  }

  async features(): Promise<FeatureInfo[]> {
    const rows = await call(this.api.GET("/api/v1/feature-catalog/"));
    return rows.map((f) => ({
      featureId: f.feature_id,
      module: f.module_code,
      moduleNameFr: f.module_name_fr,
      moduleNameEn: f.module_name_en,
      nameFr: f.name_fr,
      nameEn: f.name_en,
      benefitFr: f.benefit_fr ?? "",
      benefitEn: f.benefit_en ?? "",
      minPlanCode: f.min_plan_code,
      webMode: f.web_mode ?? "full",
      approvalStatus: f.approval_status ?? "approved",
    }));
  }
}
