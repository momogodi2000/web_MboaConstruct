import { getTranslations, setRequestLocale } from "next-intl/server";
import { PublicRequestForm } from "@/presentation/help/public-request-form";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/security", "help.security");
}

const RULES = ["scope", "noHarm", "noData", "noPublic", "detail"] as const;

/**
 * Vulnerability disclosure: how to report, what not to do, what happens next. The report goes
 * to the Security and Privacy department, which is never gated by plan. Published through
 * /.well-known/security.txt (RFC 9116).
 */
export default async function SecurityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("help.security");
  return (
    <div className="ce-container ce-section ce-stack" style={{ maxWidth: 860 }}>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <section className="ce-card" aria-labelledby="sec-rules">
        <h2 id="sec-rules">{t("rulesTitle")}</h2>
        <ul>
          {RULES.map((r) => (
            <li key={r}>{t(`rules.${r}`)}</li>
          ))}
        </ul>
      </section>
      <section className="ce-card" aria-labelledby="sec-next">
        <h2 id="sec-next">{t("nextTitle")}</h2>
        <p>{t("nextBody")}</p>
      </section>
      <section aria-labelledby="sec-form" className="ce-stack">
        <h2 id="sec-form">{t("formTitle")}</h2>
        <PublicRequestForm kinds={["SECURITY"]} />
      </section>
      <p className="ce-small ce-muted">
        {t("machine")} <a href="/.well-known/security.txt">/.well-known/security.txt</a> · <Link href="/trust">{t("trust")}</Link>
      </p>
    </div>
  );
}
