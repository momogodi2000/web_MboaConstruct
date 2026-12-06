import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { PublicRequestForm } from "@/presentation/help/public-request-form";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/help/contact", "help.contact");
}

/** Contact, sales inquiry and demo request (pre-sales). Customers with an account use the support center. */
export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("help.contact");
  const legal = await publicContainer(locale).catalog.legalIdentity().catch(() => null);
  return (
    <div className="ce-container ce-section ce-stack" style={{ maxWidth: 860 }}>
      <p className="ce-small">
        <Link href="/help">{t("back")}</Link>
      </p>
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      <Alert tone="info">
        {t("customers")} <Link href="/account/support">{t("customersLink")}</Link>
      </Alert>
      <PublicRequestForm kinds={["CONTACT", "SALES", "DEMO"]} />
      {legal && (
        <p>
          {t("email")} <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a>
        </p>
      )}
      <p className="ce-small ce-muted">{t("privacy")}</p>
    </div>
  );
}
