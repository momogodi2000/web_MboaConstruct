import { formatMoney, type Money } from "@/domain/shared/money";

export function formatDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeZone: "Africa/Douala" }).format(d);
}

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Douala" }).format(d);
}

export const money = (m: Money | null | undefined, locale: string): string => (m ? formatMoney(m, locale) : "—");

/** Turns an API enum value into readable text when no translation exists ("on_hold" → "On hold"). */
export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const s = value.replace(/[_-]+/g, " ").toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function statusTone(status: string | null | undefined): "success" | "warning" | "danger" | "info" | "neutral" {
  const s = (status ?? "").toLowerCase();
  if (/(paid|approved|succeeded|completed|active|signed|resolved|received|delivered|on_track|closed|accepted|valid)/.test(s)) return "success";
  if (/(overdue|rejected|failed|cancelled|critical|expired|suspended|over_budget|disputed|revoked|red)/.test(s)) return "danger";
  if (/(pending|draft|submitted|review|trial|past_due|grace|at_risk|in_progress|open|processing|partial|orange|warning)/.test(s)) return "warning";
  return "neutral";
}
