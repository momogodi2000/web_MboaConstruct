import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicConfig } from "@/di/config";
import { publicContainer } from "@/di/server";
import { organizationLd, softwareApplicationLd } from "@/domain/site/structured-data";
import { Link } from "@/presentation/i18n/navigation";
import { JsonLd } from "@/presentation/seo/json-ld";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "", "home");
}

const AREAS = ["site", "account", "workspace", "admin", "superAdmin"] as const;
const ROLES = ["CP", "ING", "FIN", "DOC", "TEC", "CLI", "FOU", "STR"] as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tr = await getTranslations("shell.roles");
  const tm = await getTranslations("meta");
  const c = publicContainer(locale);
  const [legal, plans] = await Promise.all([c.catalog.legalIdentity().catch(() => null), c.catalog.plans().catch(() => null)]);
  const site = publicConfig.siteUrl;
  return (
    <>
      <JsonLd
        data={[
          ...(legal ? [organizationLd(legal, site)] : []),
          softwareApplicationLd({ siteUrl: site, locale, description: tm("description"), plans, version: legal?.productVersion ?? null }),
        ]}
      />
      <section className="ce-hero">
        <div className="ce-container">
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
          <div className="ce-row" style={{ marginTop: 24 }}>
            <Link className="ce-button ce-button--accent" href="/register">{t("ctaRegister")}</Link>
            <Link className="ce-button ce-button--secondary" href="/downloads">{t("ctaDownload")}</Link>
            <Link className="ce-button ce-button--ghost ce-hero__link" href="/solutions">{t("ctaTour")}</Link>
          </div>
        </div>
      </section>
      <section className="ce-section">
        <div className="ce-container ce-stack">
          <h2>{t("ecosystemTitle")}</h2>
          <div className="ce-grid">
            <div className="ce-card"><h3>{t("desktopTitle")}</h3><p>{t("desktopBody")}</p></div>
            <div className="ce-card"><h3>{t("webTitle")}</h3><p>{t("webBody")}</p></div>
            <div className="ce-card"><h3>{t("backendTitle")}</h3><p>{t("backendBody")}</p></div>
          </div>
          <h2>{t("areasTitle")}</h2>
          <ul className="ce-grid" style={{ listStyle: "none", padding: 0 }}>
            {AREAS.map((a) => (
              <li key={a} className="ce-card ce-card--plain"><h3>{t(`areas.${a}.title`)}</h3><p className="ce-small">{t(`areas.${a}.body`)}</p></li>
            ))}
          </ul>
          <h2>{t("rolesTitle")}</h2>
          <ul className="ce-row" style={{ listStyle: "none", padding: 0 }}>
            {ROLES.map((r) => (
              <li key={r} className="ce-badge ce-badge--info">{tr(r)}</li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
