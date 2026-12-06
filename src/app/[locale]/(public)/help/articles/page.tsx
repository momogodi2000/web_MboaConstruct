import { getTranslations, setRequestLocale } from "next-intl/server";
import { publicContainer } from "@/di/server";
import { Alert } from "@/presentation/design-system/components";
import { ArticleList } from "@/presentation/help/article-list";
import { HelpSearch } from "@/presentation/help/help-search";
import { Link } from "@/presentation/i18n/navigation";
import { publicMetadata } from "@/presentation/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return publicMetadata(locale, "/help/articles", "help.articles");
}

type Search = Promise<{ search?: string; category?: string; page?: string }>;

/** Knowledge-base articles: full-text search and category filter (PostgreSQL search on the API). */
export default async function ArticlesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("help.articles");
  const current = Math.max(1, Number(sp.page) || 1);
  const help = publicContainer(locale).helpCenter;
  const [page, categories] = await Promise.all([help.articles(current, { search: sp.search, category: sp.category }).catch(() => null), help.categories().catch(() => [])]);
  const category = categories.find((c) => c.slug === sp.category);
  const query: Record<string, string> = {};
  if (sp.search) query.search = sp.search;
  if (sp.category) query.category = sp.category;
  return (
    <div className="ce-container ce-section ce-stack">
      <p className="ce-small">
        <Link href="/help">{t("back")}</Link>
      </p>
      <h1>{category ? t("titleCategory", { category: category.name }) : sp.search ? t("titleSearch", { search: sp.search }) : t("title")}</h1>
      <HelpSearch value={sp.search ?? ""} category={sp.category ?? ""} />
      {page === null ? <Alert tone="info">{t("unavailable")}</Alert> : <ArticleList page={page} current={current} query={query} pathname="/help/articles" />}
      <p>
        {t("notFound")} <Link href="/help/contact">{t("contact")}</Link>
      </p>
    </div>
  );
}
