"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { computeRoi, type RoiInputs, WEEKS_PER_MONTH } from "@/domain/site/roi";
import { formatMoney } from "@/domain/shared/money";

const FIELDS: readonly { key: keyof RoiInputs; step: number }[] = [
  { key: "users", step: 1 },
  { key: "hoursSavedPerWeek", step: 0.5 },
  { key: "hourlyCost", step: 500 },
  { key: "monthlyPrice", step: 1000 },
];

/** Every figure is typed by the visitor; the worksheet only does the arithmetic, in the open. */
export function RoiWorksheet() {
  const t = useTranslations("compare.roi");
  const locale = useLocale();
  const [inputs, setInputs] = useState<RoiInputs>({ users: 0, hoursSavedPerWeek: 0, hourlyCost: 0, monthlyPrice: 0 });
  const r = computeRoi(inputs);
  const money = (n: number) => formatMoney({ amount: String(n), currency: "XAF" }, locale);
  return (
    <div className="ce-grid">
      <form className="ce-card ce-form" onSubmit={(e) => e.preventDefault()} aria-describedby="roi-help">
        <p id="roi-help" className="ce-small ce-muted">{t("help")}</p>
        {FIELDS.map((f) => (
          <div key={f.key} className="ce-field">
            <label htmlFor={`roi-${f.key}`}>{t(`fields.${f.key}`)}</label>
            <input
              id={`roi-${f.key}`}
              type="number"
              inputMode="decimal"
              min={0}
              step={f.step}
              value={inputs[f.key] || ""}
              onChange={(e) => setInputs((p) => ({ ...p, [f.key]: Number(e.target.value) }))}
            />
          </div>
        ))}
      </form>
      <section className="ce-card" aria-live="polite" aria-labelledby="roi-result">
        <h3 id="roi-result">{t("result")}</h3>
        <dl className="ce-stack">
          <div>
            <dt>{t("hoursPerMonth")}</dt>
            <dd className="ce-data">{r.hoursPerMonth.toLocaleString(locale)}</dd>
          </div>
          <div>
            <dt>{t("valuePerMonth")}</dt>
            <dd className="ce-data">{money(r.valuePerMonth)}</dd>
          </div>
          <div>
            <dt>{t("netPerMonth")}</dt>
            <dd className="ce-data">{money(r.netPerMonth)}</dd>
          </div>
          <div>
            <dt>{t("ratio")}</dt>
            <dd className="ce-data">{r.ratio === null ? "—" : `× ${r.ratio.toLocaleString(locale)}`}</dd>
          </div>
        </dl>
        <p className="ce-small ce-muted">{t("formula", { weeks: WEEKS_PER_MONTH.toLocaleString(locale, { maximumFractionDigits: 2 }) })}</p>
        <p className="ce-small ce-muted">{t("disclaimer")}</p>
      </section>
    </div>
  );
}
