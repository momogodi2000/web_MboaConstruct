"use client";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { curveGeometry, curveIndices } from "@/domain/insights/rules";
import { type SCurve } from "@/domain/insights/types";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate } from "@/presentation/format";

const W = 640;
const H = 240;
/** Series differ by colour and by dash pattern (never colour alone); all meet 3:1 on white. */
const SERIES = [
  { key: "planned", color: "var(--ce-brand-blue)", dash: undefined },
  { key: "earned", color: "var(--ce-brand-green-dark)", dash: "8 4" },
  { key: "actual", color: "var(--ce-danger)", dash: "2 4" },
] as const;

/** S-curve (M14-02): planned value, earned value and actual cost, with the same data as a table. */
export function SCurveChart({ curve }: { curve: SCurve }) {
  const t = useTranslations("insights.executive");
  const locale = useLocale();
  const id = useId();
  const fmt = (v: number | null) => (v === null ? "—" : `${v.toLocaleString(locale, { maximumFractionDigits: 0 })} ${curve.currency}`);
  if (curve.points.length < 2) return <p className="ce-muted">{t("noCurve")}</p>;
  const g = curveGeometry(curve.points, W, H);
  const idx = curveIndices(curve.points);
  const last = curve.points[curve.points.length - 1]!;
  return (
    <>
      <svg viewBox={`-8 -8 ${W + 16} ${H + 16}`} role="img" aria-labelledby={`${id}-t ${id}-d`} style={{ width: "100%", maxWidth: W, height: "auto" }}>
        <title id={`${id}-t`}>{t("curveTitle")}</title>
        <desc id={`${id}-d`}>
          {t("curveDesc", { from: formatDate(curve.points[0]!.date, locale), to: formatDate(last.date, locale), max: fmt(g.max), spi: idx.spi ?? "—", cpi: idx.cpi ?? "—" })}
        </desc>
        <line x1={0} y1={H} x2={W} y2={H} stroke="var(--ce-border)" />
        <line x1={0} y1={0} x2={0} y2={H} stroke="var(--ce-border)" />
        {SERIES.map((s) => (g[s.key] ? <polyline key={s.key} points={g[s.key]} fill="none" stroke={s.color} strokeWidth={3} strokeDasharray={s.dash} /> : null))}
      </svg>
      <ul className="ce-legend" aria-label={t("legend")} style={{ display: "flex", gap: 16, listStyle: "none", padding: 0, flexWrap: "wrap" }}>
        {SERIES.map((s) => (
          <li key={s.key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="28" height="8" aria-hidden="true">
              <line x1={0} y1={4} x2={28} y2={4} stroke={s.color} strokeWidth={3} strokeDasharray={s.dash} />
            </svg>
            {t(`series_${s.key}`)}
          </li>
        ))}
      </ul>
      <p>
        {t("indices", { spi: idx.spi?.toLocaleString(locale) ?? "—", cpi: idx.cpi?.toLocaleString(locale) ?? "—" })}
      </p>
      <DataTable
        caption={t("curveTable")}
        rows={curve.points}
        rowKey={(p) => p.date}
        columns={[
          { key: "date", header: t("date"), cell: (p) => formatDate(p.date, locale) },
          { key: "planned", header: t("series_planned"), numeric: true, cell: (p) => fmt(p.planned) },
          { key: "earned", header: t("series_earned"), numeric: true, cell: (p) => fmt(p.earned) },
          { key: "actual", header: t("series_actual"), numeric: true, cell: (p) => fmt(p.actual) },
        ]}
      />
    </>
  );
}
