import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { HelpSearch } from "@/presentation/help/help-search";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/help", "help.home");
}

/** Public help center (support_services.md §9): search, the knowledge-base categories, contact. */
export default async function HelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("help.home");
  const categories = await publicContainer(locale).helpCenter.categories().catch(() => null);
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <HelpSearch />
      <section aria-labelledby="help-categories" className="ce-stack">
        <h2 id="help-categories">{t("categories")}</h2>
        {categories === null ? (
          <Alert tone="info">{t("unavailable")}</Alert>
        ) : (
          <ul className="ce-grid" style={{ listStyle: "none", padding: 0 }}>
            {categories.map((c) => (
              <li key={c.slug} className="ce-card">
                <Link href={{ pathname: "/help/articles", query: { category: c.slug } }}>{c.name}</Link>
                <p className="ce-small ce-muted" style={{ margin: "4px 0 0" }}>
                  {t("articleCount", { count: c.articleCount })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="help-more" className="ce-grid">
        <h2 id="help-more" className="ce-sr-only">
          {t("more")}
        </h2>
        <div className="ce-card">
          <h3>{t("faqTitle")}</h3>
          <p>{t("faqBody")}</p>
          <Link href="/help/faq">{t("faqLink")}</Link>
        </div>
        <div className="ce-card">
          <h3>{t("tutorialsTitle")}</h3>
          <p>{t("tutorialsBody")}</p>
          <Link href="/help/tutorials">{t("tutorialsLink")}</Link>
        </div>
        <div className="ce-card">
          <h3>{t("contactTitle")}</h3>
          <p>{t("contactBody")}</p>
          <Link href="/help/contact">{t("contactLink")}</Link>
        </div>
        <div className="ce-card">
          <h3>{t("accountTitle")}</h3>
          <p>{t("accountBody")}</p>
          <Link href="/account/support">{t("accountLink")}</Link>
        </div>
        <div className="ce-card">
          <h3>{t("statusTitle")}</h3>
          <p>{t("statusBody")}</p>
          <Link href="/status">{t("statusLink")}</Link>
        </div>
        <div className="ce-card">
          <h3>{t("securityTitle")}</h3>
          <p>{t("securityBody")}</p>
          <Link href="/security">{t("securityLink")}</Link>
        </div>
      </section>
      <Alert tone="info">{t("secretsNotice")}</Alert>
    </div>
  );
}
