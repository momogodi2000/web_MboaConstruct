"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { DEFAULT_PRICING_COUNTRY, planPriceFor, PRICING_COUNTRIES, zoneOf } from "@/domain/catalog/pricing";
import { type Plan } from "@/domain/catalog/types";
import { formatMoney } from "@/domain/shared/money";
import { Badge } from "@/presentation/design-system/components";
import { Link } from "@/presentation/i18n/navigation";

/** Prices come from the plans endpoint only; nothing is typed in the client. */
export function PricingTable({ plans }: { plans: readonly Plan[] }) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const [country, setCountry] = useState(DEFAULT_PRICING_COUNTRY);
  const zone = zoneOf(country);
  const names = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      return null;
    }
  }, [locale]);
  const countryName = (code: string) => names?.of(code) ?? code;
  const limit = (v: number | null) => (v === null || v < 0 ? t("unlimited") : String(v));
  return (
    <div className="ce-stack">
      <div className="ce-field" style={{ maxWidth: 360 }}>
        <label htmlFor="pricing-country">{t("country")}</label>
        <select id="pricing-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-describedby="pricing-zone">
          {PRICING_COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {countryName(c.code)} ({c.zone})
            </option>
          ))}
        </select>
        <p id="pricing-zone" className="ce-small ce-muted">{t("zoneNote", { currency: zone })}</p>
      </div>
      <fieldset className="ce-row" style={{ border: 0, padding: 0 }}>
        <legend className="ce-small">{t("cycle")}</legend>
        {(["MONTHLY", "YEARLY"] as const).map((c) => (
          <label key={c} className="ce-row" style={{ gap: 6 }}>
            <input type="radio" name="cycle" value={c} checked={cycle === c} onChange={() => setCycle(c)} />
            {t(`cycles.${c}`)}
          </label>
        ))}
      </fieldset>
      <ul className="ce-grid" style={{ listStyle: "none", padding: 0 }} aria-label={t("title")}>
        {plans.map((p) => {
          const price = planPriceFor(p, zone, cycle);
          const quoted = price.kind === "quoted";
          return (
            <li key={p.code} className="ce-card" data-plan={p.code}>
              <div className="ce-row ce-row--between">
                <h2 style={{ margin: 0 }}>{p.name}</h2>
                {p.isRecommended && <Badge tone="accent">{t("recommended")}</Badge>}
              </div>
              <p className="ce-muted ce-small">{p.description}</p>
              <p className="ce-price">
                {price.kind === "quoted" ? t("onQuote") : price.kind === "unpublished" ? t("unpublished") : formatMoney({ amount: price.amount, currency: price.currency }, locale)}
                {price.kind === "price" && <span className="ce-small ce-muted"> / {t(`per.${cycle}`)}</span>}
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
              <Link className="ce-button" href={`/register?plan=${encodeURIComponent(p.code)}`}>
                {quoted ? t("contact") : t("choose")}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
