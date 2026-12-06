import { publicMetadata } from "@/presentation/seo/metadata";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert, DefinitionList } from "@/presentation/design-system/components";
import { formatDate } from "@/presentation/format";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/legal", "legal");
}

export default async function LegalPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("legal");
  const c = publicContainer(locale);
  const [legal, eula] = await Promise.all([c.catalog.legalIdentity().catch(() => null), c.catalog.currentEula().catch(() => null)]);
  return (
    <div className="ce-container ce-section ce-stack">
      <h1>{t("title")}</h1>
      {legal ? (
        <section className="ce-card" aria-labelledby="legal-identity">
          <h2 id="legal-identity">{t("identity")}</h2>
          <DefinitionList
            items={[
              [t("product"), `${legal.productName} ${legal.productVersion}`],
              [t("licensor"), legal.licensorName],
              [t("copyright"), legal.copyrightHolder],
              [t("builder"), legal.builderName],
              [t("supervisor"), legal.supervisorName],
              [t("support"), legal.supportEmail],
              [t("legalContact"), legal.legalEmail],
              [t("privacy"), legal.privacyEmail],
              [t("versions"), `CLUF/EULA ${legal.currentEulaVersion} · ${t("terms")} ${legal.currentTermsVersion} · ${t("privacyPolicy")} ${legal.currentPrivacyVersion}`],
            ]}
          />
        </section>
      ) : (
        <Alert tone="warning" title={t("unavailable")} />
      )}
      {eula && (
        <section className="ce-card" aria-labelledby="eula">
          <h2 id="eula">{locale === "en" ? eula.titleEn : eula.titleFr}</h2>
          <p className="ce-small ce-muted">{t("eulaVersion", { version: eula.version, date: formatDate(eula.publishedAt, locale) })}</p>
          {eula.requiresLegalReview && <Alert tone="warning" title={t("draft")} />}
          <div style={{ whiteSpace: "pre-wrap" }}>{locale === "en" ? eula.bodyEn : eula.bodyFr}</div>
        </section>
      )}
    </div>
  );
}
