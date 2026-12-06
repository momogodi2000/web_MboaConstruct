"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { invoiceActions, invoiceBalance, purchaseOrderActions, situationActions } from "@/domain/finance/rules";
import { type Invoice, type PurchaseOrder, type WorkSituation } from "@/domain/finance/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDate, formatDateTime, humanize, money, statusTone } from "@/presentation/format";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { useStampDialog } from "./documents";

function Notice({ text }: { text: string | null }) {
  return text ? (
    <Alert tone="success" role="status">
      {text}
    </Alert>
  ) : null;
}

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Invoices (M6-01 draft/submit, M6-03 approve/pay) and work statements (M6-02). */
export function PortalInvoices() {
  const t = useTranslations("portal.invoices");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const key = ["portal", w.orgId, "invoices", status];
  const paged = usePaged(key, (p) => c.finance.invoices(p, status));
  const [notice, setNotice] = useState<string | null>(null);
  const canDraft = w.can("M6-01", true);
  const canSettle = w.can("M6-03", true);
  const refresh = [["portal", w.orgId, "invoices"]];

  const act = useApiMutation((v: { i: Invoice; action: "submit" | "approve" | "cancel" }) => c.finance.invoiceAction(v.i, v.action), refresh, (i) => setNotice(t("updated", { number: i.number })));
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [pay, setPay] = useState({ amount: "", reference: "" });
  const payM = useApiMutation((i: Invoice) => c.finance.payInvoice(i, pay.amount, pay.reference), refresh, (i) => {
    setPaying(null);
    setNotice(t("paid", { number: i.number }));
  });
  const payFields = useFieldErrors(payM.lastError);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [notes, setNotes] = useState("");
  const edit = useApiMutation((i: Invoice) => c.finance.updateInvoiceNotes(i, notes), refresh, (i) => {
    setEditing(null);
    setNotice(t("updated", { number: i.number }));
  });

  const [form, setForm] = useState({ number: "", invoiceDate: today(), dueDate: inDays(30), projectId: w.ctx.projects[0]?.id ?? "", notes: "" });
  const create = useApiMutation(() => c.finance.createInvoice(w.orgId, { ...form, type: w.isGuest ? "incoming" : "outgoing" }), refresh, (i) => {
    setNotice(t("created", { number: i.number }));
    setForm({ ...form, number: "", notes: "" });
  });
  const fields = useFieldErrors(create.lastError);

  return (
    <>
      <PageHeader title={t("title")} description={w.isGuest ? t("introGuest") : t("intro")} />
      <Notice text={notice} />
      <SelectField
        label={t("filter")}
        value={status}
        onChange={(e) => {
          paged.setPage(1);
          setStatus(e.target.value);
        }}
        options={[{ value: "", label: t("all") }, ...["draft", "submitted", "approved", "partially_paid", "paid", "cancelled"].map((s) => ({ value: s, label: t(`status_${s}`) }))]}
        style={{ maxWidth: 260 }}
      />
      <MutationError error={act.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(i) => i.id}
        empty={t("none")}
        columns={[
          { key: "number", header: t("number"), cell: (i) => <code>{i.number}</code> },
          { key: "type", header: t("type"), cell: (i) => t(`type_${i.type}`) },
          { key: "date", header: t("date"), cell: (i) => formatDate(i.invoiceDate, locale) },
          { key: "due", header: t("due"), cell: (i) => formatDate(i.dueDate, locale) },
          { key: "total", header: t("total"), numeric: true, cell: (i) => money(i.total, locale) },
          { key: "balance", header: t("balance"), numeric: true, cell: (i) => money({ amount: invoiceBalance(i), currency: i.total.currency }, locale) },
          { key: "status", header: t("status"), cell: (i) => <Badge tone={statusTone(i.status)}>{t(`status_${i.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (i) => {
              const a = invoiceActions(i);
              return (
                <div className="ce-row" style={{ gap: 8 }}>
                  {canDraft && a.edit && (
                    <Button size="small" variant="secondary" aria-label={t("editFor", { number: i.number })} onClick={() => { edit.clearError(); setNotes(i.notes); setEditing(i); }}>
                      {t("edit")}
                    </Button>
                  )}
                  {canDraft && a.submit && (
                    <Button size="small" aria-label={t("submitFor", { number: i.number })} onClick={() => act.mutate({ i, action: "submit" })}>
                      {t("submit")}
                    </Button>
                  )}
                  {canSettle && a.approve && (
                    <Button size="small" aria-label={t("approveFor", { number: i.number })} onClick={() => act.mutate({ i, action: "approve" })}>
                      {t("approve")}
                    </Button>
                  )}
                  {canSettle && a.pay && (
                    <Button size="small" variant="secondary" aria-label={t("payFor", { number: i.number })} onClick={() => { payM.clearError(); setPay({ amount: invoiceBalance(i), reference: "" }); setPaying(i); }}>
                      {t("pay")}
                    </Button>
                  )}
                </div>
              );
            },
          },
        ]}
      />
      {canDraft && (
        <Card title={t("new")} style={{ marginTop: 16 }}>
          <form
            className="ce-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              setNotice(null);
              create.mutate(undefined);
            }}
          >
            <TextField label={t("number")} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} error={fields.invoice_number} required />
            <TextField label={t("date")} type="date" value={form.invoiceDate} onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })} error={fields.invoice_date} />
            <TextField label={t("due")} type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} error={fields.due_date} />
            <SelectField label={t("project")} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} options={w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))} />
            <TextAreaField label={t("notes")} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <p className="ce-small ce-muted">{t("linesNote")}</p>
            <MutationError error={create.lastError} inlineFields={["invoice_number", "invoice_date", "due_date"]} orgId={w.orgId} />
            <Button type="submit" busy={create.isPending}>
              {t("create")}
            </Button>
          </form>
        </Card>
      )}
      {w.can("M6-02") && <WorkSituations />}
      <Dialog
        open={!!paying}
        title={t("payTitle", { number: paying?.number ?? "" })}
        onClose={() => setPaying(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setPaying(null)}>
              {tc("cancel")}
            </Button>
            <Button busy={payM.isPending} onClick={() => paying && payM.mutate(paying)}>
              {t("record")}
            </Button>
          </>
        }
      >
        <TextField label={t("amount")} inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} error={payFields.amount} />
        <TextField label={t("reference")} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
        <MutationError error={payM.lastError} inlineFields={["amount"]} orgId={w.orgId} />
      </Dialog>
      <Dialog
        open={!!editing}
        title={t("editTitle", { number: editing?.number ?? "" })}
        onClose={() => setEditing(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {tc("cancel")}
            </Button>
            <Button busy={edit.isPending} onClick={() => editing && edit.mutate(editing)}>
              {t("save")}
            </Button>
          </>
        }
      >
        <TextAreaField label={t("notes")} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <MutationError
          error={edit.lastError}
          orgId={w.orgId}
          onReload={() => {
            edit.clearError();
            setEditing(null);
            void qc.invalidateQueries({ queryKey: ["portal", w.orgId, "invoices"] });
          }}
        />
      </Dialog>
    </>
  );
}

/** Monthly work statements: subcontractors submit, the contractor approves and pays (M6-02). */
function WorkSituations() {
  const t = useTranslations("portal.situations");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["portal", w.orgId, "situations"];
  const paged = usePaged(key, (p) => c.finance.situations(p));
  const canWrite = w.can("M6-02", true);
  const [notice, setNotice] = useState<string | null>(null);
  const act = useApiMutation((v: { s: WorkSituation; action: "submit" | "approve" | "pay" }) => c.finance.situationAction(v.s, v.action), [key], (s) => setNotice(t("updated", { number: s.number })));
  const [form, setForm] = useState({ projectId: w.ctx.projects[0]?.id ?? "", periodStart: "", periodEnd: "", cumulativeAmount: "", retentionPercent: "5" });
  const create = useApiMutation(() => c.finance.createSituation(form), [key], (s) => setNotice(t("created", { number: s.number })));
  const fields = useFieldErrors(create.lastError);
  return (
    <Card title={t("title")} style={{ marginTop: 16 }}>
      <Notice text={notice} />
      <MutationError error={act.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(s) => s.id}
        empty={t("none")}
        columns={[
          { key: "number", header: t("number"), cell: (s) => <code>{s.number}</code> },
          { key: "period", header: t("period"), cell: (s) => `${formatDate(s.periodStart, locale)} – ${formatDate(s.periodEnd, locale)}` },
          { key: "current", header: t("current"), numeric: true, cell: (s) => money(s.currentPeriod, locale) },
          { key: "net", header: t("net"), numeric: true, cell: (s) => money(s.netDue, locale) },
          { key: "status", header: t("status"), cell: (s) => <Badge tone={statusTone(s.status)}>{t(`status_${s.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (s) => {
              const a = situationActions(s);
              return canWrite ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  {a.submit && (
                    <Button size="small" aria-label={t("submitFor", { number: s.number })} onClick={() => act.mutate({ s, action: "submit" })}>
                      {t("submit")}
                    </Button>
                  )}
                  {a.approve && !w.isGuest && (
                    <Button size="small" aria-label={t("approveFor", { number: s.number })} onClick={() => act.mutate({ s, action: "approve" })}>
                      {t("approve")}
                    </Button>
                  )}
                  {a.pay && !w.isGuest && (
                    <Button size="small" variant="secondary" aria-label={t("payFor", { number: s.number })} onClick={() => act.mutate({ s, action: "pay" })}>
                      {t("pay")}
                    </Button>
                  )}
                </div>
              ) : null;
            },
          },
        ]}
      />
      {canWrite && (
        <form
          className="ce-form"
          style={{ marginTop: 16 }}
          noValidate
          aria-label={t("new")}
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            create.mutate(undefined);
          }}
        >
          <h3 style={{ margin: 0 }}>{t("new")}</h3>
          <SelectField label={t("project")} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} options={w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))} error={fields.project} />
          <TextField label={t("start")} type="date" value={form.periodStart} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} error={fields.period_start} />
          <TextField label={t("end")} type="date" value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} error={fields.period_end} />
          <TextField label={t("cumulative")} hint={t("cumulativeHint")} inputMode="decimal" value={form.cumulativeAmount} onChange={(e) => setForm({ ...form, cumulativeAmount: e.target.value })} error={fields.cumulative_amount} />
          <TextField label={t("retention")} inputMode="decimal" value={form.retentionPercent} onChange={(e) => setForm({ ...form, retentionPercent: e.target.value })} error={fields.retention_percent} />
          <MutationError error={create.lastError} inlineFields={["project", "period_start", "period_end", "cumulative_amount", "retention_percent"]} orgId={w.orgId} />
          <Button type="submit" busy={create.isPending}>
            {t("create")}
          </Button>
        </form>
      )}
    </Card>
  );
}

/** One place for pending decisions: document stamps, work statements, purchase orders. */
export function PortalApprovals() {
  const t = useTranslations("portal.approvals");
  const ts = useTranslations("portal.situations");
  const td = useTranslations("portal.documents");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [notice, setNotice] = useState<string | null>(null);
  const docs = usePaged(["portal", w.orgId, "documents", "review"], (p) => c.collaboration.documents(p));
  const stamp = useStampDialog((d) => setNotice(td("stamped", { title: d.title })));
  const sit = usePaged(["portal", w.orgId, "situations"], (p) => c.finance.situations(p));
  const po = usePaged(["portal", w.orgId, "orders"], (p) => c.finance.purchaseOrders(p));
  const situationAct = useApiMutation((s: WorkSituation) => c.finance.situationAction(s, "approve"), [["portal", w.orgId, "situations"]], (s) => setNotice(ts("updated", { number: s.number })));
  const poAct = useApiMutation((p: PurchaseOrder) => c.finance.approvePurchaseOrder(p), [["portal", w.orgId, "orders"]], (p) => setNotice(t("poApproved", { number: p.number })));
  const showDocs = stamp.canStampHere;
  const showSituations = w.can("M6-02", true) && !w.isGuest;
  const showOrders = w.can("M6-03");
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <Notice text={notice} />
      {!showDocs && !showSituations && !showOrders && <p>{t("nothing")}</p>}
      {showDocs && (
        <Card title={t("documents")}>
          <PagedTable
            caption={t("documents")}
            paged={{ ...docs, query: { ...docs.query, data: docs.query.data && { ...docs.query.data, items: docs.query.data.items.filter((d) => d.status === "REVIEW") } } }}
            orgId={w.orgId}
            rowKey={(d) => d.id}
            empty={t("none")}
            columns={[
              { key: "title", header: td("docTitle"), cell: (d) => d.title },
              { key: "number", header: td("number"), cell: (d) => <code>{d.number}</code> },
              { key: "updated", header: td("updated"), cell: (d) => formatDateTime(d.updatedAt, locale) },
              {
                key: "a",
                header: td("actions"),
                cell: (d) => (
                  <Button size="small" variant="secondary" onClick={() => stamp.open(d)} aria-label={td("stampFor", { title: d.title })}>
                    {td("stampAction")}
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}
      {showSituations && (
        <Card title={t("situations")} style={{ marginTop: 16 }}>
          <MutationError error={situationAct.lastError} orgId={w.orgId} />
          <PagedTable
            caption={t("situations")}
            paged={{ ...sit, query: { ...sit.query, data: sit.query.data && { ...sit.query.data, items: sit.query.data.items.filter((s) => s.status === "submitted") } } }}
            orgId={w.orgId}
            rowKey={(s) => s.id}
            empty={t("none")}
            columns={[
              { key: "n", header: ts("number"), cell: (s) => <code>{s.number}</code> },
              { key: "p", header: ts("period"), cell: (s) => `${formatDate(s.periodStart, locale)} – ${formatDate(s.periodEnd, locale)}` },
              { key: "net", header: ts("net"), numeric: true, cell: (s) => money(s.netDue, locale) },
              {
                key: "a",
                header: ts("actions"),
                cell: (s) => (
                  <Button size="small" busy={situationAct.isPending && situationAct.variables?.id === s.id} onClick={() => situationAct.mutate(s)} aria-label={ts("approveFor", { number: s.number })}>
                    {ts("approve")}
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}
      {showOrders && (
        <Card title={t("orders")} style={{ marginTop: 16 }}>
          <MutationError error={poAct.lastError} orgId={w.orgId} />
          <PagedTable
            caption={t("orders")}
            paged={po}
            orgId={w.orgId}
            rowKey={(p) => p.id}
            empty={t("none")}
            columns={[
              { key: "n", header: t("poNumber"), cell: (p) => <code>{p.number}</code> },
              { key: "d", header: t("delivery"), cell: (p) => formatDate(p.expectedDelivery, locale) },
              { key: "t", header: t("total"), numeric: true, cell: (p) => money(p.total, locale) },
              { key: "s", header: t("status"), cell: (p) => <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge> },
              {
                key: "a",
                header: t("actions"),
                cell: (p) =>
                  purchaseOrderActions(p).approve && w.can("M6-03", true) ? (
                    <Button size="small" onClick={() => poAct.mutate(p)} aria-label={t("approvePo", { number: p.number })}>
                      {t("approve")}
                    </Button>
                  ) : null,
              },
            ]}
          />
        </Card>
      )}
      {stamp.dialog}
    </>
  );
}

/** Payment history with PDF receipts (M6-09). */
export function PortalPayments() {
  const t = useTranslations("portal.payments");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const paged = usePaged(["portal", w.orgId, "payments"], (p) => c.finance.payments(p));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(p) => p.id}
        empty={t("none")}
        columns={[
          { key: "date", header: t("date"), cell: (p) => formatDateTime(p.initiatedAt, locale) },
          { key: "ref", header: t("reference"), cell: (p) => p.reference || "—" },
          { key: "amount", header: t("amount"), numeric: true, cell: (p) => money(p.amount, locale) },
          { key: "method", header: t("method"), cell: (p) => `${humanize(p.method)} · ${humanize(p.provider)}` },
          { key: "status", header: t("status"), cell: (p) => <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge> },
          {
            key: "receipt",
            header: t("receipt"),
            cell: (p) =>
              p.completedAt ? (
                <a href={`/api/bff/api/v1/payments/${encodeURIComponent(p.id)}/receipt-pdf?lang=${locale}`} aria-label={t("receiptFor", { reference: p.reference || p.id })}>
                  {t("download")}
                </a>
              ) : (
                "—"
              ),
          },
        ]}
      />
    </>
  );
}
