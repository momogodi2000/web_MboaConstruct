import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicConfig } from "@/di/config";
import { localizedUrl } from "@/domain/site/routes";
import { breadcrumbLd } from "@/domain/site/structured-data";
import { WORKSPACE_MODULES } from "@/domain/workspace/modules";
import { Link } from "@/presentation/i18n/navigation";
import { JsonLd } from "@/presentation/seo/json-ld";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/solutions", "solutions");
}

const AUDIENCES = ["contractors", "engineering", "owners", "suppliers"] as const;

/** Product overview: one entry per module, each opening its product tour. */
export default async function SolutionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("solutions");
  const tt = await getTranslations("moduleTitles");
  const site = publicConfig.siteUrl;
  return (
    <div className="ce-container ce-section ce-stack">
      <JsonLd
        data={breadcrumbLd([
          { name: "ConstructEase Pro", url: localizedUrl(site, locale, "") },
          { name: t("title"), url: localizedUrl(site, locale, "/solutions") },
        ])}
      />
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <h2>{t("byAudience")}</h2>
      <ul className="ce-grid" style={{ listStyle: "none", padding: 0 }}>
        {AUDIENCES.map((a) => (
          <li key={a} className="ce-card ce-card--plain">
            <h3>{t(`audiences.${a}.title`)}</h3>
            <p className="ce-small">{t(`audiences.${a}.body`)}</p>
          </li>
        ))}
      </ul>
      <h2>{t("byModule")}</h2>
      <ul className="ce-grid" style={{ listStyle: "none", padding: 0 }}>
        {WORKSPACE_MODULES.map((m) => (
          <li key={m.code} className="ce-card">
            <h3>
              <Link href={`/solutions/${m.slug}`}>{tt(m.code)}</Link>
            </h3>
            <p className="ce-small">{t(`tour.${m.code}.summary`)}</p>
          </li>
        ))}
      </ul>
      <p className="ce-small ce-muted">{t("note")}</p>
    </div>
  );
}
