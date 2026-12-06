import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicConfig } from "@/di/config";
import { publicContainer } from "@/di/server";
import { localizedUrl } from "@/domain/site/routes";
import { breadcrumbLd } from "@/domain/site/structured-data";
import { moduleBySlug, WORKSPACE_MODULES } from "@/domain/workspace/modules";
import { Alert, Badge } from "@/presentation/design-system/components";
import { Link } from "@/presentation/i18n/navigation";
import { routing } from "@/presentation/i18n/routing";
import { JsonLd } from "@/presentation/seo/json-ld";
import { pageMetadata } from "@/presentation/seo/metadata";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => WORKSPACE_MODULES.map((m) => ({ locale, module: m.slug })));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; module: string }> }) {
  const { locale, module } = await params;
  const m = moduleBySlug(module);
  if (!m) return {};
  const t = await getTranslations({ locale, namespace: "solutions" });
  const tt = await getTranslations({ locale, namespace: "moduleTitles" });
  return pageMetadata(locale, `/solutions/${m.slug}`, tt(m.code), t(`tour.${m.code}.summary`));
}

const STEPS = ["1", "2", "3"] as const;

/**
 * Product tour of one module: what it is for, a three-step walk-through, where each part runs
 * (web or desktop), and the module's features as the public catalog lists them.
 */
export default async function ModuleTourPage({ params }: { params: Promise<{ locale: string; module: string }> }) {
  const { locale, module } = await params;
  setRequestLocale(locale);
  const m = moduleBySlug(module);
  if (!m) notFound();
  const t = await getTranslations("solutions");
  const tt = await getTranslations("moduleTitles");
  const features = await publicContainer(locale)
    .catalog.features()
    .then((all) => all.filter((f) => f.module === m.code))
    .catch(() => null);
  const site = publicConfig.siteUrl;
  const title = tt(m.code);
  return (
    <div className="ce-container ce-section ce-stack">
      <JsonLd
        data={breadcrumbLd([
          { name: "ConstructEase Pro", url: localizedUrl(site, locale, "") },
          { name: t("title"), url: localizedUrl(site, locale, "/solutions") },
          { name: title, url: localizedUrl(site, locale, `/solutions/${m.slug}`) },
        ])}
      />
      <nav aria-label={t("breadcrumb")} className="ce-small">
        <Link href="/solutions">{t("title")}</Link> › <span aria-current="page">{title}</span>
      </nav>
      <h1>
        {title} <Badge tone="info">{m.code}</Badge>
      </h1>
      <p className="ce-muted">{t(`tour.${m.code}.summary`)}</p>
      <section className="ce-stack" aria-labelledby="tour-steps">
        <h2 id="tour-steps">{t("tourTitle")}</h2>
        <ol className="ce-stack" style={{ paddingInlineStart: 20 }}>
          {STEPS.map((s) => (
            <li key={s} className="ce-tour-step">
              <strong>{t(`tour.${m.code}.steps.${s}.title`)}</strong>
              <span>{t(`tour.${m.code}.steps.${s}.body`)}</span>
            </li>
          ))}
        </ol>
      </section>
      <div className="ce-grid">
        <section className="ce-card" aria-labelledby="tour-web">
          <h2 id="tour-web">{t("onWeb")}</h2>
          <p>{t(`tour.${m.code}.web`)}</p>
        </section>
        <section className="ce-card" aria-labelledby="tour-desktop">
          <h2 id="tour-desktop">{t("onDesktop")}</h2>
          <p>{t(`tour.${m.code}.desktop`)}</p>
        </section>
      </div>
      <section className="ce-stack" aria-labelledby="tour-features">
        <h2 id="tour-features">{t("featuresTitle")}</h2>
        {features === null ? (
          <Alert tone="warning">{t("catalogUnavailable")}</Alert>
        ) : features.length === 0 ? (
          <p className="ce-muted">{t("noFeatures")}</p>
        ) : (
          <div className="ce-table-wrap">
            <table className="ce-table">
              <caption className="ce-sr-only">{t("featuresTitle")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("featureId")}</th>
                  <th scope="col">{t("feature")}</th>
                  <th scope="col">{t("onWeb")}</th>
                  <th scope="col">{t("minPlan")}</th>
                </tr>
              </thead>
              <tbody>
                {features.map((f) => (
                  <tr key={f.featureId}>
                    <td>{f.featureId}</td>
                    <td>
                      {locale === "en" ? f.nameEn : f.nameFr}
                      {(locale === "en" ? f.benefitEn : f.benefitFr) && <div className="ce-small ce-muted">{locale === "en" ? f.benefitEn : f.benefitFr}</div>}
                    </td>
                    <td>{t(`webMode.${f.webMode}`)}</td>
                    <td>{f.minPlanCode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="ce-row">
        <Link className="ce-button ce-button--accent" href="/register">{t("ctaRegister")}</Link>
        <Link className="ce-button ce-button--secondary" href="/pricing">{t("ctaPricing")}</Link>
      </p>
    </div>
  );
}
