"use client";
import { useLocale, useTranslations } from "next-intl";
import { PagedTable } from "@/presentation/access/paged-table";
import { Card, PageHeader } from "@/presentation/design-system/components";
import { formatDateTime } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { Link, usePathname } from "@/presentation/i18n/navigation";
import { TicketStatusBadge } from "@/presentation/support/support-center";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/**
 * Support inside the workspace: the user's own requests about this organization (never other
 * employees' private ones), shortcuts that carry the organization, and help articles.
 */
export function WorkspaceSupport() {
  const t = useTranslations("work.support");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const pathname = usePathname();
  const paged = usePaged(["support", "mine", w.orgId], (p) => c.support.myTickets(p, "", w.orgId));
  const articles = useApiQuery(["help", "articles", "workspace"], () => c.helpCenter.articles(1, { kind: "ARTICLE" }));
  const ctx = { organization: w.orgId, from: pathname };
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Link className="ce-button" href={{ pathname: "/account/support/new", query: ctx }}>
          {t("newRequest")}
        </Link>
        <Link className="ce-button ce-button--secondary" href={{ pathname: "/account/support/new", query: { ...ctx, type: "bug" } }}>
          {t("reportBug")}
        </Link>
        <Link className="ce-button ce-button--secondary" href="/account/support/conversations">
          {t("chat")}
        </Link>
        <Link className="ce-button ce-button--ghost" href="/help">
          {t("help")}
        </Link>
        <Link className="ce-button ce-button--ghost" href="/status">
          {t("status")}
        </Link>
      </div>
      <Card title={t("myRequests")} style={{ marginTop: 16 }}>
        <PagedTable
          caption={t("myRequests")}
          paged={paged}
          orgId={w.orgId}
          rowKey={(x) => x.id}
          empty={t("none")}
          columns={[
            { key: "ref", header: t("reference"), cell: (x) => <Link href={`/account/support/tickets/${x.id}`}>{x.reference}</Link> },
            { key: "subject", header: t("subject"), cell: (x) => x.subject },
            { key: "status", header: t("state"), cell: (x) => <TicketStatusBadge ticket={x} /> },
            { key: "updated", header: t("updated"), cell: (x) => formatDateTime(x.updatedAt, locale) },
          ]}
        />
        <p className="ce-small" style={{ marginBottom: 0 }}>
          <Link href="/account/support">{t("allRequests")}</Link>
          {w.isAdmin && (
            <>
              {" · "}
              <Link href={`/admin/${w.orgId}/support`}>{t("adminPanel")}</Link>
            </>
          )}
        </p>
      </Card>
      {articles.data && articles.data.items.length > 0 && (
        <Card title={t("articles")} style={{ marginTop: 16 }}>
          <ul style={{ margin: 0 }}>
            {articles.data.items.slice(0, 5).map((a) => (
              <li key={a.slug}>
                <Link href={`/help/articles/${a.slug}`}>{a.title}</Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
