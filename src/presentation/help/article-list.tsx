import { getLocale, getTranslations } from "next-intl/server";
import { type Page } from "@/domain/shared/page";
import { type KbArticleSummary } from "@/domain/support/types";
import { formatDate } from "@/presentation/format";
import { Link } from "@/presentation/i18n/navigation";

/** Server-rendered list of knowledge-base articles with plain pagination links. */
export async function ArticleList({ page, current, query, pathname }: { page: Page<KbArticleSummary>; current: number; query: Record<string, string>; pathname: "/help/articles" | "/help/tutorials" | "/help/faq" }) {
  const t = await getTranslations("help.list");
  const locale = await getLocale();
  if (page.items.length === 0) return <p className="ce-muted">{t("none")}</p>;
  return (
    <>
      <p className="ce-small ce-muted" role="status">
        {t("count", { count: page.count })}
      </p>
      <ul className="ce-stack" style={{ listStyle: "none", padding: 0 }}>
        {page.items.map((a) => (
          <li key={a.slug} className="ce-card">
            <h2 style={{ fontSize: "1.1rem", margin: 0 }}>
              <Link href={`/help/articles/${a.slug}`}>{a.title}</Link>
            </h2>
            <p style={{ margin: "4px 0" }}>{a.summary}</p>
            <p className="ce-small ce-muted" style={{ margin: 0 }}>
              {a.categoryName} · {t("updated", { date: formatDate(a.updatedAt, locale) })}
            </p>
          </li>
        ))}
      </ul>
      {(page.hasNext || page.hasPrevious) && (
        <nav aria-label={t("pagination")} className="ce-row">
          {page.hasPrevious && <Link href={{ pathname, query: { ...query, page: String(current - 1) } }}>{t("previous")}</Link>}
          {page.hasNext && <Link href={{ pathname, query: { ...query, page: String(current + 1) } }}>{t("next")}</Link>}
        </nav>
      )}
    </>
  );
}
