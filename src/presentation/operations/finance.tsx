"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { budgetAlert, consumedPercent } from "@/domain/operations/rules";
import { type Expense } from "@/domain/operations/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { MutationError } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, KpiCard, PageHeader, ProgressBar } from "@/presentation/design-system/components";
import { SelectField } from "@/presentation/design-system/form";
import { formatDate, money, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { useProjectPicker } from "./project-picker";

/** Project financial follow-up: budget (M3-15/M6-10), invoicing position, retention (M6-04), expenses (M6-12). */
export function OperationsFinance() {
  const t = useTranslations("operations.finance");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  const withRetention = w.can("M6-04");
  const overview = useApiQuery(["ops", w.orgId, "finance", projectId, withRetention], () => c.operations.financeOverview(projectId, withRetention), { enabled: !!projectId && w.can("M6-10") });
  if (!projectId) return empty;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {picker}
      {w.can("M6-10") && (
        <AsyncContent query={overview} orgId={w.orgId}>
          {(o) => {
            const pct = consumedPercent(o.budget.total.amount, o.budget.actual.amount);
            const alert = budgetAlert(pct);
            return (
              <>
                <div className="ce-grid ce-grid--wide" style={{ marginTop: 16 }}>
                  <KpiCard label={t("budget")} value={money(o.budget.total, locale)} />
                  <KpiCard label={t("committed")} value={money(o.budget.committed, locale)} />
                  <KpiCard label={t("actual")} value={money(o.budget.actual, locale)} hint={pct === null ? t("noBudget") : t("consumed", { percent: pct.toLocaleString(locale) })} />
                  <KpiCard label={t("remaining")} value={money(o.budget.remaining, locale)} />
                </div>
                {pct !== null && <ProgressBar value={pct} label={t("consumedLabel")} tone={alert === "none" ? "info" : alert === "80" ? "warning" : "danger"} />}
                {alert !== "none" && (
                  <Alert tone={alert === "80" ? "warning" : "danger"} role="status">
                    {t(`alert_${alert}`)}
                  </Alert>
                )}
                <div className="ce-grid ce-grid--wide" style={{ marginTop: 16 }}>
                  <KpiCard label={t("invoiced")} value={money(o.invoicing.invoiced, locale)} />
                  <KpiCard label={t("paid")} value={money(o.invoicing.paid, locale)} />
                  <KpiCard label={t("outstanding")} value={money(o.invoicing.outstanding, locale)} />
                  {o.retention && <KpiCard label={t("retention")} value={money(o.retention.outstanding, locale)} hint={t("retentionHint", { released: money(o.retention.released, locale) })} />}
                </div>
              </>
            );
          }}
        </AsyncContent>
      )}
      {w.can("M6-12") && <Expenses projectId={projectId} />}
    </>
  );
}

function Expenses({ projectId }: { projectId: string }) {
  const t = useTranslations("operations.finance");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [status, setStatus] = useState("");
  const key = ["ops", w.orgId, "expenses", projectId, status];
  const paged = usePaged(key, (p) => c.operations.expenses(projectId, p, status));
  const [notice, setNotice] = useState<string | null>(null);
  const approve = useApiMutation((e: Expense) => c.operations.approveExpense(e), [["ops", w.orgId, "expenses"]], (e) => setNotice(t("expenseApproved", { description: e.description })));
  const canApprove = w.can("M6-12", true);
  const writeDenial = w.decision("M6-12", true).denial;
  return (
    <Card title={t("expenses")} style={{ marginTop: 16 }}>
      <SelectField
        label={t("filter")}
        value={status}
        onChange={(e) => {
          paged.setPage(1);
          setStatus(e.target.value);
        }}
        options={[{ value: "", label: t("all") }, ...["pending", "approved", "rejected"].map((s) => ({ value: s, label: t(`expense_${s}`) }))]}
        style={{ maxWidth: 240 }}
      />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={approve.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("expenses")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(e) => e.id}
        empty={t("noExpenses")}
        columns={[
          { key: "date", header: t("date"), cell: (e) => formatDate(e.date, locale) },
          { key: "description", header: t("description"), cell: (e) => e.description },
          { key: "category", header: t("category"), cell: (e) => e.category || "—" },
          { key: "payee", header: t("payee"), cell: (e) => e.payee || "—" },
          { key: "amount", header: t("amount"), numeric: true, cell: (e) => money(e.amount, locale) },
          { key: "status", header: t("status"), cell: (e) => <Badge tone={statusTone(e.status)}>{t(`expense_${e.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (e) =>
              canApprove && e.status === "pending" ? (
                <Button size="small" onClick={() => approve.mutate(e)} aria-label={t("approveFor", { description: e.description })}>
                  {t("approve")}
                </Button>
              ) : null,
          },
        ]}
      />
      {!canApprove && writeDenial && <DenialNotice reason={writeDenial} featureId="M6-12" orgId={w.orgId} />}
    </Card>
  );
}
