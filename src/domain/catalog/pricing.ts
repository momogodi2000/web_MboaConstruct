import { type Plan } from "./types";

export type CurrencyZone = "XAF" | "XOF";
export type BillingCycle = "MONTHLY" | "YEARLY";

/**
 * Countries of the two CFA franc monetary unions (public facts: BEAC for the CEMAC, XAF; BCEAO
 * for the UEMOA, XOF). Cameroon first: it is the home market. Prices themselves always come from
 * the plans endpoint; this table only says which of the catalog's two price columns applies.
 */
export const PRICING_COUNTRIES: readonly { code: string; zone: CurrencyZone }[] = [
  { code: "CM", zone: "XAF" },
  { code: "GA", zone: "XAF" },
  { code: "CG", zone: "XAF" },
  { code: "TD", zone: "XAF" },
  { code: "CF", zone: "XAF" },
  { code: "GQ", zone: "XAF" },
  { code: "BJ", zone: "XOF" },
  { code: "BF", zone: "XOF" },
  { code: "CI", zone: "XOF" },
  { code: "GW", zone: "XOF" },
  { code: "ML", zone: "XOF" },
  { code: "NE", zone: "XOF" },
  { code: "SN", zone: "XOF" },
  { code: "TG", zone: "XOF" },
];

export const DEFAULT_PRICING_COUNTRY = "CM";

export const zoneOf = (country: string): CurrencyZone => PRICING_COUNTRIES.find((c) => c.code === country)?.zone ?? "XAF";

export type PlanPrice =
  | { readonly kind: "price"; readonly amount: string; readonly currency: CurrencyZone }
  /** Entreprise and other quoted plans: no public price. */
  | { readonly kind: "quoted" }
  /** The catalog publishes no price in this currency: nothing is converted or guessed. */
  | { readonly kind: "unpublished" };

/** The catalog price of a plan for a currency zone and billing cycle. */
export function planPriceFor(plan: Plan, zone: CurrencyZone, cycle: BillingCycle): PlanPrice {
  const base = cycle === "MONTHLY" ? plan.priceMonthly : plan.priceYearly;
  if (Number(base) <= 0 && plan.tierRank > 0) return { kind: "quoted" };
  if (zone === plan.currency) return { kind: "price", amount: base, currency: zone };
  if (zone === "XOF") {
    const xof = cycle === "MONTHLY" ? plan.priceXofMonthly : plan.priceXofYearly;
    if (xof === null || xof === undefined || xof === "") return { kind: "unpublished" };
    return { kind: "price", amount: xof, currency: "XOF" };
  }
  return { kind: "unpublished" };
}
