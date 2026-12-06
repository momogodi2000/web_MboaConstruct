import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/trust", "trust");
}

const TOPICS = ["isolation", "authentication", "sessions", "transport", "audit", "payments", "privacy", "availability"] as const;

/**
 * Trust Center: only measures that exist in the product today. No certification, audit report
 * or hosting claim is made (none has been obtained); contacts come from the legal identity.
 */
export default async function TrustPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("trust");
  const legal = await publicContainer(locale).catalog.legalIdentity().catch(() => null);
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <div className="ce-grid">
        {TOPICS.map((k) => (
          <section key={k} className="ce-card" aria-labelledby={`trust-${k}`}>
            <h2 id={`trust-${k}`}>{t(`topics.${k}.title`)}</h2>
            <p>{t(`topics.${k}.body`)}</p>
          </section>
        ))}
      </div>
      <section className="ce-card ce-card--plain" aria-labelledby="trust-report">
        <h2 id="trust-report">{t("reportTitle")}</h2>
        <p>
          {t("reportBody")}{" "}
          {legal && <a href={`mailto:${legal.supportEmail}?subject=Security`}>{legal.supportEmail}</a>}
        </p>
        {legal && (
          <p>
            {t("privacyContact")} <a href={`mailto:${legal.privacyEmail}`}>{legal.privacyEmail}</a>
          </p>
        )}
      </section>
      <p className="ce-small ce-muted">{t("noCertification")}</p>
      <p className="ce-row">
        <Link href="/status">{t("statusLink")}</Link>
        <Link href="/legal">{t("legalLink")}</Link>
      </p>
    </div>
  );
}
