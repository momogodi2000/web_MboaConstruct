"use client";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useMemo, useState } from "react";
import { type BillingCycle, DEFAULT_PRICING_COUNTRY, PRICING_COUNTRIES, zoneOf } from "@/domain/catalog/pricing";

/** Country and billing-cycle choice; the server-rendered cards show the matching price variant. */
export function PricingControls({ children }: { children: ReactNode }) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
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
  return (
    <div className="ce-stack ce-pricing" data-zone={zone} data-cycle={cycle}>
      <div className="ce-field" style={{ maxWidth: 360 }}>
        <label htmlFor="pricing-country">{t("country")}</label>
        <select id="pricing-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-describedby="pricing-zone">
          {PRICING_COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {countryName(c.code)} ({c.zone})
            </option>
          ))}
        </select>
        <p id="pricing-zone" className="ce-small ce-muted" aria-live="polite">
          {t("zoneNote", { currency: zone })}
        </p>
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
      {children}
    </div>
  );
}
