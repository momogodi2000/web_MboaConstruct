"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { safeActionPath } from "@/domain/notifications/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, Button, EmptyState, PageHeader } from "@/presentation/design-system/components";
import { CheckboxField } from "@/presentation/design-system/form";
import { Pagination } from "@/presentation/design-system/table";
import { formatDateTime } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

/** In-app notifications; read state is shared with the desktop through the API. */
export function NotificationsList() {
  const t = useTranslations("notifications");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState(false);
  const q = useApiQuery(["notifications", page, unread], () => c.notifications.list(page, unread));
  const read = useApiMutation((id: string) => c.notifications.markRead(id), [["notifications"]]);
  const all = useApiMutation(() => c.notifications.markAllRead(), [["notifications"]]);
  return (
    <>
      <PageHeader
        title={t("title")}
        actions={
          <Button variant="secondary" size="small" onClick={() => all.mutate(undefined)} busy={all.isPending}>
            {t("markAll")}
          </Button>
        }
      />
      <CheckboxField label={t("unreadOnly")} checked={unread} onChange={(e) => { setUnread(e.target.checked); setPage(1); }} />
      <AsyncContent query={q}>
        {(p) =>
          p.items.length === 0 ? (
            <EmptyState title={t("none")} />
          ) : (
            <>
              <ul className="ce-stack" style={{ listStyle: "none", padding: 0, marginTop: 16 }}>
                {p.items.map((n) => {
                  const path = safeActionPath(n.actionUrl);
                  return (
                    <li key={n.id} className="ce-card ce-card--plain" data-read={n.isRead}>
                      <div className="ce-row ce-row--between">
                        <h2 className="ce-h3" style={{ margin: 0 }}>
                          {!n.isRead && <span className="ce-visually-hidden">{t("unread")} </span>}
                          {n.title}
                        </h2>
                        <div className="ce-row">
                          {n.priority === "HIGH" || n.priority === "URGENT" ? <Badge tone="danger">{t(`priority.${n.priority}`)}</Badge> : null}
                          {!n.isRead && <Badge tone="info">{t("new")}</Badge>}
                        </div>
                      </div>
                      <p>{n.message}</p>
                      <div className="ce-row ce-row--between ce-small">
                        <span className="ce-muted">{formatDateTime(n.createdAt, locale)}</span>
                        <span className="ce-row">
                          {path && <a href={`/${locale}${path.replace(/^\/(fr|en)(?=\/)/, "")}`}>{t("open")}</a>}
                          {!n.isRead && (
                            <Button size="small" variant="ghost" onClick={() => read.mutate(n.id)}>
                              {t("markRead")}
                            </Button>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Pagination page={page} hasNext={p.hasNext} hasPrevious={p.hasPrevious} onPage={setPage} labels={{ previous: tc("previous"), next: tc("next"), page: tc("page") }} />
            </>
          )
        }
      </AsyncContent>
    </>
  );
}
