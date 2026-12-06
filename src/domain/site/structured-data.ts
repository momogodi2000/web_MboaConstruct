import { type LegalIdentity, type Plan } from "../catalog/types";
import { planPriceFor } from "../catalog/pricing";

/** schema.org JSON-LD builders (pure). Every value comes from the API or the page itself. */
export type JsonLd = Record<string, unknown>;

const CONTEXT = "https://schema.org";

/** The legal identity published by the backend (never retyped in the client). */
export function organizationLd(legal: LegalIdentity, siteUrl: string): JsonLd {
  return {
    "@context": CONTEXT,
    "@type": "Organization",
    name: legal.licensorName,
    url: legal.websiteUrl || siteUrl,
    logo: `${siteUrl}/icons/icon-512.png`,
    email: legal.supportEmail,
    contactPoint: [
      { "@type": "ContactPoint", contactType: "customer support", email: legal.supportEmail, availableLanguage: ["fr", "en"] },
      { "@type": "ContactPoint", contactType: "privacy", email: legal.privacyEmail },
    ],
  };
}

/**
 * The product. Offers are listed only when the catalog answered, and only for plans with a
 * public price (quoted plans are left out rather than shown at 0).
 */
export function softwareApplicationLd(opts: { siteUrl: string; locale: string; description: string; plans: readonly Plan[] | null; version?: string | null }): JsonLd {
  const offers = (opts.plans ?? []).flatMap((p) => {
    const price = planPriceFor(p, p.currency === "XOF" ? "XOF" : "XAF", "MONTHLY");
    if (price.kind !== "price") return [];
    return [{ "@type": "Offer", name: p.name, price: price.amount, priceCurrency: price.currency, url: `${opts.siteUrl}/${opts.locale}/pricing` }];
  });
  return {
    "@context": CONTEXT,
    "@type": "SoftwareApplication",
    name: "ConstructEase Pro",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Windows, Linux, Web",
    inLanguage: ["fr", "en"],
    description: opts.description,
    url: `${opts.siteUrl}/${opts.locale}`,
    ...(opts.version ? { softwareVersion: opts.version } : {}),
    ...(offers.length ? { offers } : {}),
  };
}

export function breadcrumbLd(items: readonly { name: string; url: string }[]): JsonLd {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.url })),
  };
}

export function faqLd(entries: readonly { question: string; answer: string }[]): JsonLd {
  return {
    "@context": CONTEXT,
    "@type": "FAQPage",
    mainEntity: entries.map((e) => ({ "@type": "Question", name: e.question, acceptedAnswer: { "@type": "Answer", text: e.answer } })),
  };
}

/** JSON for a <script type="application/ld+json">: "<" is escaped so no tag can close early. */
export const serializeLd = (ld: JsonLd | readonly JsonLd[]): string => JSON.stringify(ld).replace(/</g, "\\u003c");
