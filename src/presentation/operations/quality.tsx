"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canResolveNc, isOpenNc } from "@/domain/operations/rules";
import { type NcSeverity, type NonConformity } from "@/domain/operations/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDate, statusTone } from "@/presentation/format";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { useProjectPicker } from "./project-picker";

const SEVERITIES: readonly NcSeverity[] = ["MINOR", "MAJOR", "CRITICAL"];
/** Roles that follow up and close non-conformities (quality control side). */
const QUALITY = new Set(["CP", "ING"]);

/** Non-conformity register with corrective actions (M4-13). */
export function OperationsQuality() {
  const t = useTranslations("operations.quality");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  const key = ["ops", w.orgId, "ncs", projectId];
  const paged = usePaged(key, (p) => c.operations.nonConformities(projectId, p));
  const [notice, setNotice] = useState<string | null>(null);
  const canFollow = !!w.role && QUALITY.has(w.role);
  const resolve = useApiMutation((nc: NonConformity) => c.operations.resolveNc(projectId, nc), [key], (nc) => setNotice(t("resolved", { number: nc.number })));
  const [acting, setActing] = useState<NonConformity | null>(null);
  const [action, setAction] = useState({ description: "", dueDate: "" });
  const addAction = useApiMutation((nc: NonConformity) => c.operations.addCorrectiveAction(projectId, nc, action.description, action.dueDate).then(() => nc), [key], (nc) => {
    setActing(null);
    setNotice(t("actionAdded", { number: nc.number }));
  });
  const actionFields = useFieldErrors(addAction.lastError);
  const [form, setForm] = useState({ title: "", description: "", severity: "MINOR" as NcSeverity, location: "" });
  const create = useApiMutation(() => c.operations.declareNc(projectId, form), [key], (nc) => {
    setNotice(t("created", { number: nc.number }));
    setForm({ ...form, title: "", description: "", location: "" });
  });
  const fields = useFieldErrors(create.lastError);
  if (!projectId) return empty;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {picker}
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={resolve.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(n) => n.id}
        empty={t("none")}
        columns={[
          { key: "number", header: t("number"), cell: (n) => <code>{n.number}</code> },
          { key: "title", header: t("ncTitle"), cell: (n) => n.title },
          { key: "severity", header: t("severity"), cell: (n) => <Badge tone={n.severity === "MINOR" ? "neutral" : "danger"}>{t(`severity_${n.severity}`)}</Badge> },
          { key: "deadline", header: t("deadline"), cell: (n) => formatDate(n.deadline, locale) },
          {
            key: "actions-list",
            header: t("corrective"),
            cell: (n) =>
              n.actions.length ? (
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  {n.actions.map((a) => (
                    <li key={a.id}>
                      {a.description} · {t(`action_${a.status}`)}
                    </li>
                  ))}
                </ul>
              ) : (
                "—"
              ),
          },
          { key: "status", header: t("status"), cell: (n) => <Badge tone={statusTone(n.status)}>{t(`status_${n.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (n) =>
              canFollow && isOpenNc(n) ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => {
                      addAction.clearError();
                      setAction({ description: "", dueDate: "" });
                      setActing(n);
                    }}
                    aria-label={t("addActionFor", { number: n.number })}
                  >
                    {t("addAction")}
                  </Button>
                  {canResolveNc(n) && (
                    <Button size="small" onClick={() => resolve.mutate(n)} aria-label={t("resolveFor", { number: n.number })}>
                      {t("resolve")}
                    </Button>
                  )}
                </div>
              ) : null,
          },
        ]}
      />
      {w.can("M4-13", true) && (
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
            <TextField label={t("ncTitle")} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={fields.title} required />
            <TextAreaField label={t("description")} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={fields.description} />
            <SelectField label={t("severity")} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as NcSeverity })} options={SEVERITIES.map((s) => ({ value: s, label: t(`severity_${s}`) }))} />
            <TextField label={t("location")} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            <p className="ce-small ce-muted">{t("photosNote")}</p>
            <MutationError error={create.lastError} inlineFields={["title", "description"]} orgId={w.orgId} />
            <Button type="submit" busy={create.isPending}>
              {t("declare")}
            </Button>
          </form>
        </Card>
      )}
      <Dialog
        open={!!acting}
        title={t("actionTitle", { number: acting?.number ?? "" })}
        onClose={() => setActing(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setActing(null)}>
              {tc("cancel")}
            </Button>
            <Button busy={addAction.isPending} onClick={() => acting && addAction.mutate(acting)}>
              {t("addAction")}
            </Button>
          </>
        }
      >
        <TextAreaField label={t("actionDescription")} rows={3} value={action.description} onChange={(e) => setAction({ ...action, description: e.target.value })} error={actionFields.description} />
        <TextField label={t("dueDate")} type="date" value={action.dueDate} onChange={(e) => setAction({ ...action, dueDate: e.target.value })} error={actionFields.due_date} />
        <MutationError error={addAction.lastError} inlineFields={["description", "due_date"]} orgId={w.orgId} />
      </Dialog>
    </>
  );
}
