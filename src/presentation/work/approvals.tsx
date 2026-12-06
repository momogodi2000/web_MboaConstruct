"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { APPROVAL_KINDS, blockReason, canDecide, COMMENT_MAX, isOverdue } from "@/domain/approvals/rules";
import { type ApprovalItem, type ApprovalKind, type Decision, type InboxFilters } from "@/domain/approvals/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, DefinitionList, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextAreaField } from "@/presentation/design-system/form";
import { formatDate, formatDateTime, money, statusTone } from "@/presentation/format";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/**
 * Approval inbox (Wave 3 workflow engine): every step waiting on the user across invoices, POs,
 * expenses, documents, leave and the other approvable records. Self-approval is never offered.
 */
export function ApprovalInbox() {
  const t = useTranslations("work.approvals");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const userId = w.ctx.user.id;
  const [filters, setFilters] = useState<InboxFilters>({ state: "PENDING" });
  const key = ["work", w.orgId, "approvals"];
  const paged = usePaged([...key, filters], (p) => c.approvals.inbox(w.orgId, filters, p));
  const [open, setOpen] = useState<ApprovalItem | null>(null);
  const [comment, setComment] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const decide = useApiMutation(
    ({ item, decision }: { item: ApprovalItem; decision: Decision }) => c.approvals.decide(w.orgId, item, decision, comment),
    [key],
    (r) => {
      setOpen(null);
      setNotice(t(r.state === "PENDING" ? "movedOn" : `done_${r.state}`, { reference: r.reference }));
    },
  );
  const fields = useFieldErrors(decide.lastError);
  const show = (item: ApprovalItem) => {
    decide.clearError();
    setComment("");
    setOpen(item);
  };
  const tabs = (["PENDING", "DECIDED"] as const).map((s) => (
    <Button key={s} variant={filters.state === s ? "primary" : "secondary"} size="small" aria-pressed={filters.state === s} onClick={() => setFilters({ ...filters, state: s })}>
      {t(`tab_${s}`)}
    </Button>
  ));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="ce-row" role="group" aria-label={t("stateFilter")} style={{ gap: 8 }}>
          {tabs}
        </div>
        <SelectField
          label={t("kind")}
          value={filters.kind ?? ""}
          onChange={(e) => setFilters({ ...filters, kind: (e.target.value || undefined) as ApprovalKind | undefined })}
          options={[{ value: "", label: t("allKinds") }, ...APPROVAL_KINDS.map((k) => ({ value: k, label: t(`kind_${k}`) }))]}
          style={{ maxWidth: 240 }}
        />
        <SelectField
          label={t("project")}
          value={filters.projectId ?? ""}
          onChange={(e) => setFilters({ ...filters, projectId: e.target.value || undefined })}
          options={[{ value: "", label: t("allProjects") }, ...w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))]}
          style={{ maxWidth: 280 }}
        />
      </div>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <PagedTable
        caption={t(`caption_${filters.state}`)}
        paged={paged}
        orgId={w.orgId}
        rowKey={(i) => i.id}
        empty={t(`none_${filters.state}`)}
        columns={[
          { key: "reference", header: t("reference"), cell: (i) => <code>{i.reference}</code> },
          {
            key: "title",
            header: t("subject"),
            cell: (i) => (
              <>
                <span>{i.title}</span>
                <br />
                <span className="ce-small ce-muted">{t(`kind_${i.kind}`)}{i.projectName ? ` · ${i.projectName}` : ""}</span>
              </>
            ),
          },
          { key: "requester", header: t("requestedBy"), cell: (i) => i.requestedByName },
          { key: "amount", header: t("amount"), cell: (i) => money(i.amount, locale) },
          { key: "step", header: t("step"), cell: (i) => t("stepOf", { step: i.step, steps: i.steps, name: i.stepName }) },
          {
            key: "due",
            header: t("due"),
            cell: (i) => (isOverdue(i) ? <Badge tone="danger">{t("overdue", { date: formatDate(i.dueAt, locale) })}</Badge> : formatDate(i.dueAt, locale)),
          },
          { key: "state", header: t("state"), cell: (i) => <Badge tone={statusTone(i.state)}>{t(`state_${i.state}`)}</Badge> },
          {
            key: "open",
            header: t("actions"),
            cell: (i) => (
              <Button size="small" variant={canDecide(i, userId) ? "primary" : "secondary"} onClick={() => show(i)} aria-label={t("openFor", { action: canDecide(i, userId) ? t("review") : t("details"), reference: i.reference })}>
                {canDecide(i, userId) ? t("review") : t("details")}
              </Button>
            ),
          },
        ]}
      />
      <p className="ce-small ce-muted">{t("dutiesNote")}</p>
      <Dialog
        open={!!open}
        title={open ? t("dialogTitle", { reference: open.reference }) : ""}
        onClose={() => setOpen(null)}
        actions={
          open && canDecide(open, userId) ? (
            <>
              <Button variant="secondary" onClick={() => setOpen(null)}>
                {tc("cancel")}
              </Button>
              <Button variant="secondary" busy={decide.isPending && decide.variables?.decision === "RETURN"} onClick={() => decide.mutate({ item: open, decision: "RETURN" })}>
                {t("return")}
              </Button>
              <Button variant="danger" busy={decide.isPending && decide.variables?.decision === "REJECT"} onClick={() => decide.mutate({ item: open, decision: "REJECT" })}>
                {t("reject")}
              </Button>
              <Button busy={decide.isPending && decide.variables?.decision === "APPROVE"} onClick={() => decide.mutate({ item: open, decision: "APPROVE" })}>
                {t("approve")}
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setOpen(null)}>
              {tc("close")}
            </Button>
          )
        }
      >
        {open && (
          <div className="ce-stack">
            <DefinitionList
              items={[
                [t("subject"), open.title],
                [t("kind"), t(`kind_${open.kind}`)],
                [t("project"), open.projectName ?? "—"],
                [t("requestedBy"), `${open.requestedByName} · ${formatDateTime(open.requestedAt, locale)}`],
                [t("amount"), money(open.amount, locale)],
                [t("step"), t("stepOf", { step: open.step, steps: open.steps, name: open.stepName })],
                [t("due"), formatDate(open.dueAt, locale)],
              ]}
            />
            <h3 style={{ margin: 0 }}>{t("history")}</h3>
            <ol aria-label={t("history")} style={{ display: "grid", gap: 6, margin: 0 }}>
              {open.history.map((h, n) => (
                <li key={n}>
                  <strong>{t(`decision_${h.decision}`)}</strong> · {h.actorName} · {formatDateTime(h.at, locale)}
                  {h.stepName && <span className="ce-small ce-muted"> · {h.stepName}</span>}
                  {h.comment && <p className="ce-small" style={{ margin: 0 }}>{h.comment}</p>}
                </li>
              ))}
            </ol>
            {canDecide(open, userId) ? (
              <>
                <TextAreaField
                  label={t("comment")}
                  hint={t("commentHint")}
                  rows={3}
                  maxLength={COMMENT_MAX}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  error={fields.comment ? t("commentRequired") : undefined}
                />
                <MutationError error={decide.lastError} inlineFields={["comment"]} orgId={w.orgId} />
              </>
            ) : (
              <Alert tone="info">{t(`blocked_${blockReason(open, userId) ?? "NOT_ASSIGNED"}`)}</Alert>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
