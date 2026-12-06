"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, PageHeader } from "@/presentation/design-system/components";
import { DataTable, Pagination } from "@/presentation/design-system/table";
import { formatDateTime, humanize, money, statusTone } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

export function AccountPayments() {
  const t = useTranslations("account.payments");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const [page, setPage] = useState(1);
  const q = useApiQuery(["payments", page], () => c.billing.payments(page));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <AsyncContent query={q}>
        {(p) => (
          <>
            <DataTable
              caption={t("caption")}
              rows={p.items}
              rowKey={(r) => r.id}
              empty={t("none")}
              columns={[
                { key: "ref", header: t("reference"), cell: (r) => <span className="ce-data">{r.reference || r.id.slice(0, 8)}</span> },
                { key: "amount", header: t("amount"), numeric: true, cell: (r) => money(r.amount, locale) },
                { key: "method", header: t("method"), cell: (r) => humanize(r.method) },
                { key: "status", header: t("status"), cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
                { key: "date", header: t("date"), cell: (r) => formatDateTime(r.initiatedAt, locale) },
              ]}
            />
            <Pagination page={page} hasNext={p.hasNext} hasPrevious={p.hasPrevious} onPage={setPage} labels={{ previous: tc("previous"), next: tc("next"), page: tc("page") }} />
          </>
        )}
      </AsyncContent>
    </>
  );
}
