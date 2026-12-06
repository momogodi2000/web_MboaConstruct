import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { publicConfig } from "@/di/config";
import { publicContainer } from "@/di/server";
import { isDomainError } from "@/domain/shared/errors";
import { localizedUrl } from "@/domain/site/routes";
import { breadcrumbLd } from "@/domain/site/structured-data";
import { formatDate } from "@/presentation/format";
import { ArticleVote } from "@/presentation/help/article-vote";
import { Link } from "@/presentation/i18n/navigation";
import { JsonLd } from "@/presentation/seo/json-ld";
import { pageMetadata } from "@/presentation/seo/metadata";

type Params = Promise<{ locale: string; slug: string }>;

/** One request per render for metadata and page; a missing article is a real 404. */
const load = cache(async (locale: string, slug: string) => {
  try {
    return await publicContainer(locale).helpCenter.article(slug);
  } catch (e) {
    if (isDomainError(e) && e.kind === "not_found") return null;
    throw e;
  }
});

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, slug } = await params;
  const a = await load(locale, slug).catch(() => null);
  if (!a) return {};
  return pageMetadata(locale, `/help/articles/${slug}`, a.title, a.summary || a.title);
}

/** A knowledge-base article: plain text paragraphs (never HTML from the API), vote, contact. */
export default async function ArticlePage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("help.article");
  const a = await load(locale, slug);
  if (!a) notFound();
  const site = publicConfig.siteUrl;
  return (
    <div className="ce-container ce-section ce-stack" style={{ maxWidth: 860 }}>
      <JsonLd
        data={breadcrumbLd([
          { name: t("crumbHelp"), url: localizedUrl(site, locale, "/help") },
          { name: a.categoryName, url: `${localizedUrl(site, locale, "/help/articles")}?category=${encodeURIComponent(a.categorySlug)}` },
          { name: a.title, url: localizedUrl(site, locale, `/help/articles/${a.slug}`) },
        ])}
      />
      <nav aria-label={t("breadcrumb")} className="ce-small">
        <Link href="/help">{t("crumbHelp")}</Link> › <Link href={{ pathname: "/help/articles", query: { category: a.categorySlug } }}>{a.categoryName}</Link>
      </nav>
      <article className="ce-stack">
        <h1>{a.title}</h1>
        <p className="ce-small ce-muted">{t("updated", { date: formatDate(a.updatedAt, locale) })}</p>
        {a.body.split(/\n{2,}/).map((p, i) => (
          <p key={i} style={{ whiteSpace: "pre-wrap" }}>
            {p}
          </p>
        ))}
        {a.videoUrl && /^https:\/\//.test(a.videoUrl) && (
          <p>
            <a href={a.videoUrl} rel="noopener noreferrer" target="_blank">
              {t("video")}
            </a>
          </p>
        )}
      </article>
      <ArticleVote slug={a.slug} />
      <p>
        {t("stillStuck")} <Link href="/help/contact">{t("contact")}</Link> · <Link href="/account/support/new">{t("newRequest")}</Link>
      </p>
    </div>
  );
}
