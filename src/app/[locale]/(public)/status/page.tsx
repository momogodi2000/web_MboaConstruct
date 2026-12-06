import { getTranslations, setRequestLocale } from "next-intl/server";
import { serverContainer } from "@/di/server";
import { Badge } from "@/presentation/design-system/components";

export const dynamic = "force-dynamic";

export default async function StatusPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("status");
  const c = await serverContainer(locale);
  const health = await c.catalog.health().catch(() => null);
  const ok = health?.status === "ok" || health?.status === "ready";
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <section className="ce-card" aria-labelledby="status-api">
        <h2 id="status-api">{t("api")}</h2>
        <p>{health ? <Badge tone={ok ? "success" : "warning"}>{ok ? t("operational") : t("degraded")}</Badge> : <Badge tone="danger">{t("unreachable")}</Badge>}</p>
        {health && (
          <ul>
            {Object.entries(health.checks).map(([k, v]) => (
              <li key={k}>
                {t(`checks.${k === "database" || k === "cache" ? k : "other"}`, { name: k })}: <Badge tone={v ? "success" : "danger"}>{v ? t("up") : t("down")}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
