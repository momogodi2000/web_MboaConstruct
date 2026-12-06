import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer, serverContainer } from "@/di/server";
import { splitIncidents } from "@/domain/support/rules";
import { type Incident } from "@/domain/support/types";
import { publicStatus } from "@/domain/site/status";
import { Badge } from "@/presentation/design-system/components";
import { formatDateTime } from "@/presentation/format";
import { publicMetadata } from "@/presentation/seo/metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/status", "status");
}

const TONE = { operational: "success", degraded: "warning", unavailable: "danger" } as const;

/**
 * Public status: public component names only. Internal check names (database, cache...) and
 * infrastructure details are never shown (support_services.md §status; Sprint 18).
 */
export default async function StatusPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("status");
  const c = await serverContainer(locale);
  const [health, incidents] = await Promise.all([c.catalog.health().catch(() => null), publicContainer(locale).helpCenter.incidents().catch(() => null)]);
  const feed = incidents ? splitIncidents(incidents) : null;
  const checkedAt = new Date().toISOString();
  const components = publicStatus(health);
  const overall = components.some((x) => x.state === "unavailable") ? "unavailable" : components.some((x) => x.state === "degraded") ? "degraded" : "operational";
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p role="status">
        <Badge tone={TONE[overall]}>{t(`overall.${overall}`)}</Badge>
      </p>
      <section className="ce-card" aria-labelledby="status-components">
        <h2 id="status-components">{t("components")}</h2>
        <ul className="ce-list">
          {components.map((x) => (
            <li key={x.id} className="ce-row ce-row--between">
              <span>
                <strong>{t(`component.${x.id}.name`)}</strong>
                <br />
                <span className="ce-small ce-muted">{t(`component.${x.id}.body`)}</span>
              </span>
              <Badge tone={TONE[x.state]}>{t(`state.${x.state}`)}</Badge>
            </li>
          ))}
        </ul>
      </section>
      {feed === null ? (
        <p className="ce-small ce-muted">{t("incidents.unavailable")}</p>
      ) : (
        <>
          <IncidentList id="status-active" title={t("incidents.active")} empty={t("incidents.noneActive")} items={feed.active} locale={locale} t={t} />
          <IncidentList id="status-scheduled" title={t("incidents.scheduled")} empty={t("incidents.noneScheduled")} items={feed.scheduled} locale={locale} t={t} />
          <IncidentList id="status-history" title={t("incidents.history")} empty={t("incidents.noneHistory")} items={feed.history} locale={locale} t={t} />
        </>
      )}
      <p className="ce-small ce-muted">{t("checkedAt", { at: formatDateTime(checkedAt, locale) })}</p>
      <p className="ce-small ce-muted">{t("note")}</p>
    </div>
  );
}

type T = (key: string) => string;

function IncidentList({ id, title, empty, items, locale, t }: { id: string; title: string; empty: string; items: readonly Incident[]; locale: string; t: T }) {
  return (
    <section className="ce-card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {items.length === 0 ? (
        <p className="ce-muted">{empty}</p>
      ) : (
        <ul className="ce-list">
          {items.map((i) => (
            <li key={i.id}>
              <p style={{ margin: 0 }}>
                <strong>{i.title}</strong> <Badge tone={i.status === "RESOLVED" ? "success" : i.status === "SCHEDULED" ? "info" : "warning"}>{t(`incidents.state.${i.status}`)}</Badge>
              </p>
              <p className="ce-small ce-muted" style={{ margin: "4px 0" }}>
                {i.components.map((x) => t(`incidents.component.${x}`)).join(", ")} · {formatDateTime(i.scheduledFor ?? i.startedAt, locale)}
              </p>
              <p style={{ margin: 0 }}>{i.message}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
