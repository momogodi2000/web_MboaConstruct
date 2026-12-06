import { useLocale, useTranslations } from "next-intl";
import { type BillingCycle, type CurrencyZone, planPriceFor, PRICING_COUNTRIES } from "@/domain/catalog/pricing";
import { type Plan } from "@/domain/catalog/types";
import { formatMoney } from "@/domain/shared/money";
import { Badge } from "@/presentation/design-system/components";
import { PricingControls } from "./pricing-controls";

const ZONES: readonly CurrencyZone[] = ["XAF", "XOF"];
const CYCLES: readonly BillingCycle[] = ["MONTHLY", "YEARLY"];

function countryNames(locale: string) {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale], { type: "region" });
  } catch {
    names = null;
  }
  return PRICING_COUNTRIES.map((c) => ({ ...c, label: names?.of(c.code) ?? c.code }));
}

/**
 * Prices come from the plans endpoint only; nothing is typed in the client. The cards are
 * rendered on the server with every (zone, cycle) price; the small client control only switches
 * which variant is displayed (CSS on two data attributes), so the page hydrates almost nothing.
 */
export function PricingTable({ plans }: { plans: readonly Plan[] }) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const limit = (v: number | null) => (v === null || v < 0 ? t("unlimited") : String(v));
  return (
    <PricingControls countries={countryNames(locale)}>
      <ul className="ce-grid" style={{ listStyle: "none", padding: 0 }} aria-label={t("title")}>
        {plans.map((p) => {
          const quoted = planPriceFor(p, "XAF", "MONTHLY").kind === "quoted";
          return (
            <li key={p.code} className="ce-card" data-plan={p.code}>
              <div className="ce-row ce-row--between">
                <h2 style={{ margin: 0 }}>{p.name}</h2>
                {p.isRecommended && <Badge tone="accent">{t("recommended")}</Badge>}
              </div>
              <p className="ce-muted ce-small">{p.description}</p>
              <p className="ce-price">
                {ZONES.flatMap((zone) =>
                  CYCLES.map((cycle) => {
                    const price = planPriceFor(p, zone, cycle);
                    return (
                      <span key={`${zone}-${cycle}`} className="ce-price-variant" data-zone={zone} data-cycle={cycle}>
                        {price.kind === "quoted" ? t("onQuote") : price.kind === "unpublished" ? t("unpublished") : formatMoney({ amount: price.amount, currency: price.currency }, locale)}
                        {price.kind === "price" && <span className="ce-small ce-muted"> / {t(`per.${cycle}`)}</span>}
                      </span>
                    );
                  }),
                )}
              </p>
              {p.trialDays ? <p className="ce-small">{t("trial", { days: p.trialDays })}</p> : null}
              <ul className="ce-small">
                <li>{t("limits.projects")}: {limit(p.maxProjects)}</li>
                <li>{t("limits.fullSeats")}: {limit(p.fullSeats)}</li>
                <li>{t("limits.lightSeats")}: {limit(p.lightSeats)}</li>
                <li>{t("limits.guests")}: {limit(p.externalGuests)}</li>
                <li>{t("limits.storage")}: {p.maxStorageGb === null || p.maxStorageGb < 0 ? t("unlimited") : `${p.maxStorageGb} Go`}</li>
                {p.offlineGraceDays !== null && <li>{t("limits.offline", { days: p.offlineGraceDays })}</li>}
              </ul>
              {/* A plain link rendered on the server: next/link would add a client component (and its
                  prefetch observer) to every card, which the pricing page pays for at hydration. */}
              <a className="ce-button" href={`/${locale}/register?plan=${encodeURIComponent(p.code)}`}>
                {quoted ? t("contact") : t("choose")}
              </a>
            </li>
          );
        })}
      </ul>
    </PricingControls>
  );
}
