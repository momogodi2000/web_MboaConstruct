import { describe, expect, it } from "vitest";
import { planPriceFor, PRICING_COUNTRIES, zoneOf } from "@/domain/catalog/pricing";
import { type LegalIdentity, type Plan } from "@/domain/catalog/types";
import { consentModeState, CONSENT_MAX_AGE_DAYS, isTrackablePath, makeConsent, parseConsent } from "@/domain/site/consent";
import { computeRoi, WEEKS_PER_MONTH } from "@/domain/site/roi";
import { languageAlternates, localizedUrl, PRIVATE_PREFIXES, PUBLIC_PAGES } from "@/domain/site/routes";
import { publicStatus } from "@/domain/site/status";
import { breadcrumbLd, faqLd, organizationLd, serializeLd, softwareApplicationLd } from "@/domain/site/structured-data";

const plan = (over: Partial<Plan> = {}): Plan => ({
  code: "PLAN_X", name: "X", description: "", priceMonthly: "25000.00", priceYearly: "250000.00", currency: "XAF",
  priceXofMonthly: null, priceXofYearly: null, trialDays: null, maxProjects: 1, maxMembers: 1, maxStorageGb: 1,
  fullSeats: 1, lightSeats: 1, externalGuests: 1, offlineGraceDays: 7, tierRank: 1, isRecommended: false, supportTier: "", ...over,
});

const legal: LegalIdentity = {
  productName: "ConstructEase Pro", productVersion: "1.0.0", licensorName: "Licensor", builderName: "ETS MONTHE NETWORK",
  supervisorName: "S", copyrightHolder: "C", supportEmail: "support@x.cm", legalEmail: "legal@x.cm", privacyEmail: "privacy@x.cm",
  websiteUrl: "https://x.cm", builtByCreditFr: "", builtByCreditEn: "", currentEulaVersion: "1", currentTermsVersion: "1", currentPrivacyVersion: "1",
};

describe("pricing zones (catalog prices only)", () => {
  it("maps CEMAC to XAF and UEMOA to XOF, Cameroon first", () => {
    expect(PRICING_COUNTRIES[0]).toEqual({ code: "CM", zone: "XAF" });
    expect(zoneOf("SN")).toBe("XOF");
    expect(zoneOf("GA")).toBe("XAF");
    expect(zoneOf("ZZ")).toBe("XAF");
  });
  it("returns the catalog price of the zone, never a conversion", () => {
    expect(planPriceFor(plan(), "XAF", "MONTHLY")).toEqual({ kind: "price", amount: "25000.00", currency: "XAF" });
    expect(planPriceFor(plan(), "XAF", "YEARLY")).toEqual({ kind: "price", amount: "250000.00", currency: "XAF" });
    expect(planPriceFor(plan(), "XOF", "MONTHLY")).toEqual({ kind: "unpublished" });
    expect(planPriceFor(plan({ priceXofMonthly: "26000.00", priceXofYearly: "" }), "XOF", "MONTHLY")).toEqual({ kind: "price", amount: "26000.00", currency: "XOF" });
    expect(planPriceFor(plan({ priceXofYearly: "" }), "XOF", "YEARLY")).toEqual({ kind: "unpublished" });
    expect(planPriceFor(plan({ currency: "XOF" }), "XAF", "MONTHLY")).toEqual({ kind: "unpublished" });
  });
  it("keeps quoted plans quoted and the free plan at 0", () => {
    expect(planPriceFor(plan({ priceMonthly: "0.00", tierRank: 4 }), "XAF", "MONTHLY")).toEqual({ kind: "quoted" });
    expect(planPriceFor(plan({ priceMonthly: "0.00", tierRank: 0 }), "XAF", "MONTHLY")).toEqual({ kind: "price", amount: "0.00", currency: "XAF" });
  });
});

describe("structured data (JSON-LD)", () => {
  it("builds the Organization from the backend legal identity", () => {
    const ld = organizationLd(legal, "https://site.cm");
    expect(ld).toMatchObject({ "@type": "Organization", name: "Licensor", url: "https://x.cm", email: "support@x.cm", logo: "https://site.cm/icons/icon-512.png" });
    expect(organizationLd({ ...legal, websiteUrl: "" }, "https://site.cm").url).toBe("https://site.cm");
  });
  it("lists offers only for priced catalog plans", () => {
    const ld = softwareApplicationLd({ siteUrl: "https://s", locale: "fr", description: "d", plans: [plan({ name: "Essentiel" }), plan({ name: "Entreprise", priceMonthly: "0", tierRank: 4 })], version: "1.2" });
    expect(ld.offers).toEqual([{ "@type": "Offer", name: "Essentiel", price: "25000.00", priceCurrency: "XAF", url: "https://s/fr/pricing" }]);
    expect(ld.softwareVersion).toBe("1.2");
    const none = softwareApplicationLd({ siteUrl: "https://s", locale: "en", description: "d", plans: null });
    expect(none).not.toHaveProperty("offers");
    expect(none).not.toHaveProperty("softwareVersion");
    const xof = softwareApplicationLd({ siteUrl: "https://s", locale: "en", description: "d", plans: [plan({ currency: "XOF" })] });
    expect((xof.offers as { priceCurrency: string }[])[0]!.priceCurrency).toBe("XOF");
  });
  it("builds breadcrumbs and FAQ, and escapes < in the serialized block", () => {
    expect(breadcrumbLd([{ name: "A", url: "u1" }, { name: "B", url: "u2" }]).itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "A", item: "u1" },
      { "@type": "ListItem", position: 2, name: "B", item: "u2" },
    ]);
    const faq = faqLd([{ question: "Q?", answer: "</script><b>" }]);
    expect(faq.mainEntity).toHaveLength(1);
    const text = serializeLd(faq);
    expect(text).not.toContain("</script>");
    expect(JSON.parse(text).mainEntity[0].acceptedAnswer.text).toBe("</script><b>");
  });
});

describe("analytics consent (Consent Mode v2)", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  it("denies everything by default and never grants ads", () => {
    expect(consentModeState(null)).toEqual({ ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" });
    expect(consentModeState(makeConsent(true, now))).toMatchObject({ ad_storage: "denied", analytics_storage: "granted" });
  });
  it("parses a stored choice, rejecting malformed, old-version, future or expired ones", () => {
    const c = makeConsent(true, now);
    expect(parseConsent(JSON.stringify(c), now)).toEqual(c);
    expect(parseConsent(null, now)).toBeNull();
    expect(parseConsent("{bad", now)).toBeNull();
    expect(parseConsent(JSON.stringify({ ...c, version: 0 }), now)).toBeNull();
    expect(parseConsent(JSON.stringify({ ...c, analytics: "yes" }), now)).toBeNull();
    expect(parseConsent(JSON.stringify({ ...c, decidedAt: "nope" }), now)).toBeNull();
    const old = makeConsent(false, new Date(now.getTime() - (CONSENT_MAX_AGE_DAYS + 1) * 86_400_000));
    expect(parseConsent(JSON.stringify(old), now)).toBeNull();
    const future = makeConsent(false, new Date(now.getTime() + 86_400_000));
    expect(parseConsent(JSON.stringify(future), now)).toBeNull();
  });
  it("never tracks authenticated areas", () => {
    for (const p of ["/fr/account", "/en/workspace/x", "/fr/admin/o/members", "/en/super-admin"]) expect(isTrackablePath(p)).toBe(false);
    for (const p of ["/fr", "/en/pricing", "/fr/accountability"]) expect(isTrackablePath(p)).toBe(true);
  });
});

describe("site routes, ROI and public status", () => {
  it("builds localized URLs and hreflang alternates with x-default", () => {
    expect(localizedUrl("https://s.cm/", "en", "/pricing")).toBe("https://s.cm/en/pricing");
    expect(languageAlternates("https://s.cm", "")).toEqual({ fr: "https://s.cm/fr", en: "https://s.cm/en", "x-default": "https://s.cm/fr" });
    expect(PUBLIC_PAGES.map((p) => p.path)).toContain("/trust");
    expect(PRIVATE_PREFIXES).toContain("/fr/workspace");
  });
  it("restates the visitor's own figures only", () => {
    const r = computeRoi({ users: 4, hoursSavedPerWeek: 2, hourlyCost: 1000, monthlyPrice: 25000 });
    expect(r.hoursPerMonth).toBeCloseTo(4 * 2 * WEEKS_PER_MONTH, 1);
    expect(r.valuePerMonth).toBe(Math.round(8 * WEEKS_PER_MONTH * 1000));
    expect(r.netPerMonth).toBe(r.valuePerMonth - 25000);
    expect(r.ratio).toBeCloseTo(r.valuePerMonth / 25000, 2);
    expect(computeRoi({ users: -3, hoursSavedPerWeek: Number.NaN, hourlyCost: 10, monthlyPrice: 0 })).toEqual({ hoursPerMonth: 0, valuePerMonth: 0, netPerMonth: 0, ratio: null });
  });
  it("shows public components only, never internal check names", () => {
    expect(publicStatus(null)).toEqual([{ id: "web", state: "operational" }, { id: "api", state: "unavailable" }]);
    expect(publicStatus({ status: "ready", checks: { database: true, cache: true } })[1]).toEqual({ id: "api", state: "operational" });
    expect(publicStatus({ status: "ready", checks: { database: true, cache: false } })[1]!.state).toBe("degraded");
    expect(publicStatus({ status: "starting", checks: {} })[1]!.state).toBe("degraded");
    expect(JSON.stringify(publicStatus({ status: "ok", checks: { database: true } }))).not.toContain("database");
  });
});
