"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type Plan } from "@/domain/catalog/types";
import { formatMoney } from "@/domain/shared/money";
import { Badge } from "@/presentation/design-system/components";
import { Link } from "@/presentation/i18n/navigation";

/** Prices come from the plans endpoint only; nothing is typed in the client. */
export function PricingTable({ plans }: { plans: readonly Plan[] }) {
  const t = useTranslations("pricing");
  const locale = useLocale();
  const [cycle, setCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const limit = (v: number | null) => (v === null || v < 0 ? t("unlimited") : String(v));
  return (
    <div className="ce-stack">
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
          const price = cycle === "MONTHLY" ? p.priceMonthly : p.priceYearly;
          const quoted = Number(price) <= 0 && p.tierRank > 0;
          return (
            <li key={p.code} className="ce-card" data-plan={p.code}>
              <div className="ce-row ce-row--between">
                <h2 style={{ margin: 0 }}>{p.name}</h2>
                {p.isRecommended && <Badge tone="accent">{t("recommended")}</Badge>}
              </div>
              <p className="ce-muted ce-small">{p.description}</p>
              <p className="ce-price">
                {quoted ? t("onQuote") : formatMoney({ amount: price, currency: p.currency }, locale)}
                {!quoted && <span className="ce-small ce-muted"> / {t(`per.${cycle}`)}</span>}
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
