import { getTranslations, setRequestLocale } from "next-intl/server";
import { serverContainer } from "@/di/server";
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
  const health = await c.catalog.health().catch(() => null);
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
      <p className="ce-small ce-muted">{t("checkedAt", { at: formatDateTime(checkedAt, locale) })}</p>
      <p className="ce-small ce-muted">{t("note")}</p>
    </div>
  );
}
