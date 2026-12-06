import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { faqLd } from "@/domain/site/structured-data";
import { Alert } from "@/presentation/design-system/components";
import { Link } from "@/presentation/i18n/navigation";
import { JsonLd } from "@/presentation/seo/json-ld";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/help/faq", "help.faq");
}

/** Frequently asked questions: the FAQ entries of the knowledge base, answers in full. */
export default async function FaqPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("help.faq");
  const help = publicContainer(locale).helpCenter;
  const list = await help.articles(1, { kind: "FAQ" }).catch(() => null);
  const entries = list ? (await Promise.all(list.items.map((a) => help.article(a.slug).catch(() => null)))).filter((a) => a !== null) : [];
  return (
    <div className="ce-container ce-section ce-stack" style={{ maxWidth: 860 }}>
      <p className="ce-small">
        <Link href="/help">{t("back")}</Link>
      </p>
      <h1>{t("title")}</h1>
      {list === null ? (
        <Alert tone="info">{t("unavailable")}</Alert>
      ) : entries.length === 0 ? (
        <p className="ce-muted">{t("none")}</p>
      ) : (
        <>
          <JsonLd data={faqLd(entries.map((a) => ({ question: a.title, answer: a.body })))} />
          {entries.map((a) => (
            <details key={a.slug} className="ce-card">
              <summary style={{ fontWeight: 600, cursor: "pointer" }}>{a.title}</summary>
              {a.body.split(/\n{2,}/).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </details>
          ))}
        </>
      )}
      <p>
        {t("more")} <Link href="/help/contact">{t("contact")}</Link>
      </p>
    </div>
  );
}
