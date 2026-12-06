/**
 * Analytics consent (GA4, Consent Mode v2). Everything is denied until the visitor chooses;
 * necessary cookies (session, language) are not part of the choice. Ads are never granted.
 */
export interface ConsentChoice {
  readonly analytics: boolean;
  /** ISO date of the choice; the banner asks again after CONSENT_MAX_AGE_DAYS. */
  readonly decidedAt: string;
  readonly version: number;
}

export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE_DAYS = 180;
export const CONSENT_STORAGE_KEY = "ce_consent";

export function parseConsent(raw: string | null | undefined, now: Date = new Date()): ConsentChoice | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ConsentChoice>;
    if (typeof v.analytics !== "boolean" || typeof v.decidedAt !== "string" || v.version !== CONSENT_VERSION) return null;
    const at = Date.parse(v.decidedAt);
    if (Number.isNaN(at) || now.getTime() - at > CONSENT_MAX_AGE_DAYS * 86_400_000 || at > now.getTime() + 60_000) return null;
    return { analytics: v.analytics, decidedAt: v.decidedAt, version: CONSENT_VERSION };
  } catch {
    return null;
  }
}

export const makeConsent = (analytics: boolean, now: Date = new Date()): ConsentChoice => ({ analytics, decidedAt: now.toISOString(), version: CONSENT_VERSION });

type ConsentValue = "granted" | "denied";

/** Consent Mode v2 state: ads are always denied; analytics follows the choice. */
export function consentModeState(choice: ConsentChoice | null): Record<"ad_storage" | "ad_user_data" | "ad_personalization" | "analytics_storage", ConsentValue> {
  return {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: choice?.analytics ? "granted" : "denied",
  };
}

/** Authenticated areas are never measured. */
export const isTrackablePath = (pathname: string): boolean => !/^\/(fr|en)\/(account|workspace|admin|super-admin)(\/|$)/.test(pathname);
