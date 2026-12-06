"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canReview } from "@/domain/operations/rules";
import { type ApprovalStep, type ApprovalWorkflow } from "@/domain/operations/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextAreaField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { useProjectPicker } from "./project-picker";

const MAX_STEPS = 4;

/**
 * Document approval circuits (M5-05 one step, M5-06 multi-step). Each decision carries the step
 * version in If-Match: a decision made elsewhere meanwhile is shown as a conflict, never overwritten.
 * Contract gap: there is no endpoint to list circuits, so this page shows the circuits started here.
 */
export function OperationsCircuits() {
  const t = useTranslations("operations.circuits");
  const c = useContainer();
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  const docs = useApiQuery(["ops", w.orgId, "circuit-docs"], () => c.collaboration.documents(1));
  const members = useApiQuery(["ops", w.orgId, "members", projectId], () => c.operations.members(projectId), { enabled: !!projectId });
  const maxSteps = w.can("M5-06", true) ? MAX_STEPS : 1;
  const [documentId, setDocumentId] = useState("");
  const [approvers, setApprovers] = useState<string[]>([""]);
  const [circuits, setCircuits] = useState<ApprovalWorkflow[]>([]);
  const start = useApiMutation(() => c.operations.startCircuit(documentId, approvers), [["portal", w.orgId]], (wf) => {
    setCircuits((list) => [wf, ...list]);
    setApprovers([""]);
  });
  const fields = useFieldErrors(start.lastError);
  if (!projectId) return empty;
  const candidates = (docs.data?.items ?? []).filter((d) => d.status === "DRAFT" && (!d.projectId || d.projectId === projectId));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {picker}
      {w.can("M5-05", true) && (
        <Card title={t("new")} style={{ marginTop: 16 }}>
          <form
            className="ce-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              start.mutate(undefined);
            }}
          >
            <SelectField
              label={t("document")}
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              options={[{ value: "", label: t("chooseDocument") }, ...candidates.map((d) => ({ value: d.id, label: `${d.number} — ${d.title}` }))]}
              error={fields.document}
            />
            {approvers.map((a, i) => (
              <SelectField
                key={i}
                label={t("stepApprover", { n: i + 1 })}
                value={a}
                onChange={(e) => setApprovers(approvers.map((x, j) => (j === i ? e.target.value : x)))}
                options={[{ value: "", label: t("chooseApprover") }, ...(members.data ?? []).map((m) => ({ value: m.userId, label: `${m.name} (${m.role})` }))]}
                error={i === 0 ? fields.steps : undefined}
              />
            ))}
            {approvers.length < maxSteps && (
              <Button type="button" variant="secondary" onClick={() => setApprovers([...approvers, ""])}>
                {t("addStep")}
              </Button>
            )}
            {maxSteps === 1 && <p className="ce-small ce-muted">{t("singleStepNote")}</p>}
            <MutationError error={start.lastError} inlineFields={["document", "steps"]} orgId={w.orgId} />
            <Button type="submit" busy={start.isPending}>
              {t("start")}
            </Button>
          </form>
        </Card>
      )}
      {circuits.length === 0 ? (
        <p className="ce-muted" style={{ marginTop: 16 }}>
          {t("listGap")}
        </p>
      ) : (
        circuits.map((wf) => <Circuit key={wf.id} workflow={wf} onChange={(next) => setCircuits((list) => list.map((x) => (x.id === next.id ? next : x)))} />)
      )}
    </>
  );
}

function Circuit({ workflow, onChange }: { workflow: ApprovalWorkflow; onChange: (w: ApprovalWorkflow) => void }) {
  const t = useTranslations("operations.circuits");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [comments, setComments] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const review = useApiMutation((v: { step: ApprovalStep; decision: "approved" | "rejected" }) => c.operations.reviewStep(v.step, v.decision, comments), [["portal", w.orgId]], (step) => {
    const steps = workflow.steps.map((s) => (s.id === step.id ? step : s));
    const status = step.status === "REJECTED" ? "CANCELLED" : steps.every((s) => s.status !== "PENDING") ? "COMPLETED" : "ACTIVE";
    onChange({ ...workflow, steps, status });
    setComments("");
    setNotice(t(step.status === "APPROVED" ? "approved" : "rejected", { n: step.number }));
  });
  const fields = useFieldErrors(review.lastError);
  const mine = workflow.steps.find((s) => canReview(workflow, s, w.ctx.user.id));
  return (
    <Card title={workflow.title} style={{ marginTop: 16 }} actions={<Badge tone={statusTone(workflow.status)}>{t(`wf_${workflow.status}`)}</Badge>}>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <DataTable
        caption={t("steps", { title: workflow.title })}
        rows={[...workflow.steps].sort((a, b) => a.number - b.number)}
        rowKey={(s) => s.id}
        columns={[
          { key: "n", header: t("step"), numeric: true, cell: (s) => s.number },
          { key: "who", header: t("approver"), cell: (s) => s.approverEmail },
          { key: "status", header: t("status"), cell: (s) => <Badge tone={statusTone(s.status)}>{t(`step_${s.status}`)}</Badge> },
          { key: "at", header: t("reviewedAt"), cell: (s) => (s.reviewedAt ? formatDateTime(s.reviewedAt, locale) : "—") },
          { key: "comments", header: t("comments"), cell: (s) => s.comments || "—" },
        ]}
      />
      {mine && (
        <div className="ce-form" style={{ marginTop: 12 }}>
          <TextAreaField label={t("yourComments")} rows={2} value={comments} onChange={(e) => setComments(e.target.value)} error={fields.comments} />
          {/* No reload endpoint exists for circuits (contract gap): a conflict is reported without a reload action. */}
          <MutationError error={review.lastError} inlineFields={["comments"]} orgId={w.orgId} />
          <div className="ce-row" style={{ gap: 8 }}>
            <Button busy={review.isPending} onClick={() => review.mutate({ step: mine, decision: "approved" })}>
              {t("approve")}
            </Button>
            <Button variant="danger" busy={review.isPending} onClick={() => review.mutate({ step: mine, decision: "rejected" })}>
              {t("reject")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
