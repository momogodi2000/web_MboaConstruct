"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AsyncContent } from "@/presentation/access/async-content";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { ConfirmDialog } from "@/presentation/design-system/dialog";
import { TextAreaField } from "@/presentation/design-system/form";
import { DataTable, Pagination } from "@/presentation/design-system/table";
import { formatDateTime, humanize, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

export function AccountPrivacy() {
  const t = useTranslations("account.privacy");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const [page, setPage] = useState(1);
  const [exported, setExported] = useState(false);
  const [ask, setAsk] = useState(false);
  const [reason, setReason] = useState("");
  const deletion = useApiQuery(["deletion"], () => c.account.deletionRequest());
  const legal = useApiQuery(["legal-acceptances"], () => c.account.legalAcceptances());
  const activity = useApiQuery(["activity", page], () => c.account.activity(page));
  const exp = useApiMutation(() => c.account.requestDataExport(), [], () => setExported(true));
  const del = useApiMutation((r: string) => c.account.requestDeletion(r), [["deletion"]], () => setAsk(false));
  const cancel = useApiMutation(() => c.account.cancelDeletion(), [["deletion"]]);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-stack">
        <Card title={t("exportTitle")}>
          <p>{t("exportBody")}</p>
          {exported && <Alert tone="success" role="status">{t("exportDone")}</Alert>}
          {exp.lastError && <Alert tone="danger" role="alert">{exp.lastError.message}</Alert>}
          <Button variant="secondary" onClick={() => exp.mutate(undefined)} busy={exp.isPending}>
            {t("export")}
          </Button>
        </Card>
        <Card title={t("deletionTitle")}>
          <AsyncContent query={deletion}>
            {(d) =>
              d && d.status === "pending" ? (
                <div className="ce-stack">
                  <p>
                    <Badge tone="warning">{t("pending")}</Badge> {formatDateTime(d.requestedAt, locale)}
                  </p>
                  <div>
                    <Button variant="secondary" onClick={() => cancel.mutate(undefined)} busy={cancel.isPending}>
                      {t("cancelDeletion")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="ce-stack">
                  <p>{t("deletionBody")}</p>
                  {d && (
                    <p className="ce-small">
                      {t("lastRequest")} <Badge tone={statusTone(d.status)}>{humanize(d.status)}</Badge>
                    </p>
                  )}
                  <div>
                    <Button variant="danger" onClick={() => setAsk(true)}>
                      {t("requestDeletion")}
                    </Button>
                  </div>
                </div>
              )
            }
          </AsyncContent>
        </Card>
        <Card title={t("legalTitle")}>
          <AsyncContent query={legal}>
            {(rows) => (
              <DataTable
                caption={t("legalCaption")}
                rows={rows}
                rowKey={(r) => r.id}
                empty={tc("none")}
                columns={[
                  { key: "v", header: t("version"), cell: (r) => r.version },
                  { key: "l", header: t("language"), cell: (r) => r.language.toUpperCase() },
                  { key: "s", header: t("surface"), cell: (r) => r.surface },
                  { key: "d", header: t("date"), cell: (r) => formatDateTime(r.acceptedAt, locale) },
                ]}
              />
            )}
          </AsyncContent>
        </Card>
        <Card title={t("activityTitle")}>
          <AsyncContent query={activity}>
            {(p) => (
              <>
                <DataTable
                  caption={t("activityCaption")}
                  rows={p.items}
                  rowKey={(r) => r.id}
                  empty={tc("none")}
                  columns={[
                    { key: "a", header: t("action"), cell: (r) => humanize(r.action) },
                    { key: "o", header: t("object"), cell: (r) => humanize(r.objectType) },
                    { key: "d", header: t("date"), cell: (r) => formatDateTime(r.createdAt, locale) },
                  ]}
                />
                <Pagination page={page} hasNext={p.hasNext} hasPrevious={p.hasPrevious} onPage={setPage} labels={{ previous: tc("previous"), next: tc("next"), page: tc("page") }} />
              </>
            )}
          </AsyncContent>
        </Card>
      </div>
      <ConfirmDialog
        open={ask}
        danger
        title={t("requestDeletion")}
        confirmLabel={t("confirmDeletion")}
        cancelLabel={tc("cancel")}
        busy={del.isPending}
        onCancel={() => setAsk(false)}
        onConfirm={() => del.mutate(reason)}
        message={
          <div className="ce-stack">
            <p>{t("deletionWarning")}</p>
            <TextAreaField label={t("reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
            {del.lastError && (
              <p role="alert" className="ce-field__error">
                {del.lastError.message}
              </p>
            )}
          </div>
        }
      />
    </>
  );
}
