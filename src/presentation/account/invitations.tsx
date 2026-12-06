"use client";
import { useLocale, useTranslations } from "next-intl";
import { AsyncContent } from "@/presentation/access/async-content";
import { Button, Card, EmptyState, PageHeader } from "@/presentation/design-system/components";
import { formatDate } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

export function AccountInvitations() {
  const t = useTranslations("account.invitations");
  const locale = useLocale();
  const c = useContainer();
  const q = useApiQuery(["invitations"], () => c.account.invitations());
  const accept = useApiMutation((id: string) => c.account.acceptInvitation(id), [["invitations"], ["workspace"]]);
  const decline = useApiMutation((id: string) => c.account.declineInvitation(id), [["invitations"]]);
  const err = accept.lastError ?? decline.lastError;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {err && (
        <p role="alert" className="ce-field__error">
          {err.message}
        </p>
      )}
      <AsyncContent query={q}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title={t("none")} />
          ) : (
            <ul className="ce-stack" style={{ listStyle: "none", padding: 0 }}>
              {rows.map((i) => (
                <li key={i.id}>
                  <Card title={i.organizationName}>
                    <p>
                      {t("role", { role: i.roleName })} · {t("expires", { date: formatDate(i.expiresAt, locale) })}
                    </p>
                    <div className="ce-row">
                      <Button onClick={() => accept.mutate(i.id)} busy={accept.isPending}>
                        {t("accept")}
                      </Button>
                      <Button variant="secondary" onClick={() => decline.mutate(i.id)} busy={decline.isPending}>
                        {t("decline")}
                      </Button>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )
        }
      </AsyncContent>
    </>
  );
}
