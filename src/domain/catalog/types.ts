export interface PlanFeatureGrant {
  readonly featureId: string;
  readonly included: boolean;
}

/** A subscription plan as configured in the backend (prices are never typed in the client). */
export interface Plan {
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly priceMonthly: string;
  readonly priceYearly: string;
  readonly currency: string;
  readonly priceXofMonthly: string | null;
  readonly priceXofYearly: string | null;
  readonly trialDays: number | null;
  readonly maxProjects: number | null;
  readonly maxMembers: number | null;
  readonly maxStorageGb: number | null;
  readonly fullSeats: number | null;
  readonly lightSeats: number | null;
  readonly externalGuests: number | null;
  readonly offlineGraceDays: number | null;
  readonly tierRank: number;
  readonly isRecommended: boolean;
  readonly supportTier: string;
}

export interface LegalIdentity {
  readonly productName: string;
  readonly productVersion: string;
  readonly licensorName: string;
  readonly builderName: string;
  readonly supervisorName: string;
  readonly copyrightHolder: string;
  readonly supportEmail: string;
  readonly legalEmail: string;
  readonly privacyEmail: string;
  readonly websiteUrl: string;
  readonly builtByCreditFr: string;
  readonly builtByCreditEn: string;
  readonly currentEulaVersion: string;
  readonly currentTermsVersion: string;
  readonly currentPrivacyVersion: string;
}

export interface Eula {
  readonly version: string;
  readonly titleFr: string;
  readonly titleEn: string;
  readonly bodyFr: string;
  readonly bodyEn: string;
  readonly publishedAt: string;
  readonly requiresLegalReview: boolean;
}

/** Latest signed desktop release for one platform (null fields when nothing is published). */
export interface DesktopRelease {
  readonly platform: "windows" | "linux";
  readonly version: string | null;
  readonly downloadUrl: string | null;
  readonly sha256: string | null;
  readonly publishedAt: string | null;
  readonly notes: string | null;
  readonly notesFr?: string | null;
  readonly notesEn?: string | null;
  readonly sizeBytes?: number | null;
}

export interface ServiceHealth {
  readonly status: string;
  readonly checks: Readonly<Record<string, boolean>>;
}

/** Plans sorted by tier, Entreprise last (it is quoted, not priced). */
export const sortPlans = (plans: readonly Plan[]): Plan[] => [...plans].sort((a, b) => a.tierRank - b.tierRank);

/** Catalog entry of one feature ID (names and benefit in both languages). */
export interface FeatureInfo {
  readonly featureId: string;
  readonly module: string;
  readonly moduleNameFr: string;
  readonly moduleNameEn: string;
  readonly nameFr: string;
  readonly nameEn: string;
  readonly benefitFr: string;
  readonly benefitEn: string;
  readonly minPlanCode: string;
  readonly webMode: "full" | "read" | "none";
  readonly approvalStatus: "approved" | "proposed";
}
