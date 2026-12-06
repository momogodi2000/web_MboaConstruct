import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { ArticleList } from "@/presentation/help/article-list";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/help/tutorials", "help.tutorials");
}

/** Tutorials published in the knowledge base (kind TUTORIAL). */
export default async function TutorialsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("help.tutorials");
  const current = Math.max(1, Number((await searchParams).page) || 1);
  const page = await publicContainer(locale).helpCenter.articles(current, { kind: "TUTORIAL" }).catch(() => null);
  return (
    <div className="ce-container ce-section ce-stack">
      <p className="ce-small">
        <Link href="/help">{t("back")}</Link>
      </p>
      <h1>{t("title")}</h1>
      <p className="ce-muted">{t("intro")}</p>
      {page === null ? <Alert tone="info">{t("unavailable")}</Alert> : <ArticleList page={page} current={current} query={{}} pathname="/help/tutorials" />}
    </div>
  );
}
