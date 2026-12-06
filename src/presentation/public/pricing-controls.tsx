"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { type BillingCycle, type CurrencyZone, DEFAULT_PRICING_COUNTRY, zoneOf } from "@/domain/catalog/pricing";

/**
 * Country and billing-cycle choice; the server-rendered cards show the matching price variant.
 * Country names come from the server (Intl.DisplayNames is costly on a phone's first load).
 */
export function PricingControls({ countries, children }: { countries: readonly { code: string; zone: CurrencyZone; label: string }[]; children: ReactNode }) {
  const t = useTranslations("pricing");
  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
  const [country, setCountry] = useState(DEFAULT_PRICING_COUNTRY);
  const zone = zoneOf(country);
  return (
    <div className="ce-stack ce-pricing" data-zone={zone} data-cycle={cycle}>
      <div className="ce-field" style={{ maxWidth: 360 }}>
        <label htmlFor="pricing-country">{t("country")}</label>
        <select id="pricing-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-describedby="pricing-zone">
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label} ({c.zone})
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
