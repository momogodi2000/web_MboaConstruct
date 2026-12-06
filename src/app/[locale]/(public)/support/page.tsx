import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/support", "supportPage");
}

/** Support entry point. The help center, tickets and chat arrive with the support service (Sprint 19). */
export default async function SupportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("supportPage");
  const legal = await publicContainer(locale).catalog.legalIdentity().catch(() => null);
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <div className="ce-grid">
        <section className="ce-card" aria-labelledby="support-contact">
          <h2 id="support-contact">{t("contactTitle")}</h2>
          {legal ? (
            <p>
              {t("contactBody")} <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a>
            </p>
          ) : (
            <p className="ce-muted">{t("contactUnavailable")}</p>
          )}
        </section>
        <section className="ce-card" aria-labelledby="support-docs">
          <h2 id="support-docs">{t("docsTitle")}</h2>
          <p>{t("docsBody")}</p>
          <Link href="/documentation">{t("docsLink")}</Link>
        </section>
        <section className="ce-card" aria-labelledby="support-status">
          <h2 id="support-status">{t("statusTitle")}</h2>
          <p>{t("statusBody")}</p>
          <Link href="/status">{t("statusLink")}</Link>
        </section>
      </div>
      <Alert tone="info">{t("secretsNotice")}</Alert>
    </div>
  );
}
