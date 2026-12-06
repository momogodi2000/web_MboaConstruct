import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/support", "supportPage");
}

const CARDS = [
  { key: "help", href: "/help" },
  { key: "center", href: "/account/support" },
  { key: "contact", href: "/help/contact" },
  { key: "status", href: "/status" },
  { key: "security", href: "/security" },
  { key: "docs", href: "/documentation" },
] as const;

/** Support entry point (Sprint 19): where to look, where to ask, how to follow a request. */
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
        {CARDS.map((c) => (
          <section key={c.key} className="ce-card" aria-labelledby={`support-${c.key}`}>
            <h2 id={`support-${c.key}`}>{t(`cards.${c.key}.title`)}</h2>
            <p>{t(`cards.${c.key}.body`)}</p>
            <Link href={c.href}>{t(`cards.${c.key}.link`)}</Link>
          </section>
        ))}
      </div>
      {legal ? (
        <p>
          {t("contactBody")} <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a>
        </p>
      ) : (
        <p className="ce-muted">{t("contactUnavailable")}</p>
      )}
      <Alert tone="info">{t("secretsNotice")}</Alert>
    </div>
  );
}
