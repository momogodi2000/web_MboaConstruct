"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { expiryState } from "@/domain/insights/rules";
import { type LeaveRequest } from "@/domain/insights/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextAreaField } from "@/presentation/design-system/form";
import { formatDate } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { today } from "./denied";

const EXPIRY_TONE = { none: "neutral", expired: "danger", soon: "warning", valid: "success" } as const;
/** Leave decisions are shown to site managers and engineers; the API checks M12-06 on every call. */
const LEAVE_DECIDERS = new Set(["CP", "ING"]);

function useWorkerNames() {
  const c = useContainer();
  const w = useWorkspace();
  const q = useApiQuery(["insights", w.orgId, "workers"], () => c.insights.workers(w.orgId), { enabled: w.can("M12-01") });
  return (id: string) => q.data?.get(id) ?? id.slice(0, 8);
}

/** Workforce follow-up: qualifications with expiry alerts (M12-05) and leave requests (M12-06). */
export function InsightsHr() {
  const t = useTranslations("insights.hr");
  const w = useWorkspace();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {w.can("M12-05") && <Certifications />}
      {w.can("M12-06") && <Leave />}
    </>
  );
}

function Certifications() {
  const t = useTranslations("insights.hr");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const name = useWorkerNames();
  const [validity, setValidity] = useState<"" | "valid" | "invalid">("");
  const paged = usePaged(["insights", w.orgId, "certifications", validity], (p) => c.insights.certifications(w.orgId, p, validity));
  const now = today();
  return (
    <Card title={t("certifications")}>
      <SelectField
        label={t("validity")}
        value={validity}
        onChange={(e) => {
          paged.setPage(1);
          setValidity(e.target.value as typeof validity);
        }}
        options={[
          { value: "", label: t("all") },
          { value: "valid", label: t("valid") },
          { value: "invalid", label: t("invalid") },
        ]}
        style={{ maxWidth: 240 }}
      />
      <PagedTable
        caption={t("certifications")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(x) => x.id}
        empty={t("noCertifications")}
        columns={[
          { key: "worker", header: t("worker"), cell: (x) => name(x.workerId) },
          { key: "name", header: t("certification"), cell: (x) => x.name },
          { key: "issuer", header: t("issuedBy"), cell: (x) => x.issuedBy || "—" },
          { key: "expiry", header: t("expiry"), cell: (x) => formatDate(x.expiry, locale) },
          {
            key: "state",
            header: t("state"),
            cell: (x) => {
              const s = x.isValid ? expiryState(x.expiry, now) : "expired";
              return <Badge tone={EXPIRY_TONE[s]}>{t(`expiry_${s}`)}</Badge>;
            },
          },
        ]}
      />
    </Card>
  );
}

function Leave() {
  const t = useTranslations("insights.hr");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const name = useWorkerNames();
  const key = ["insights", w.orgId, "leave"];
  const paged = usePaged(key, (p) => c.insights.leaveRequests(w.orgId, p));
  const [notice, setNotice] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [reason, setReason] = useState("");
  const approve = useApiMutation(
    async (l: LeaveRequest) => {
      await c.insights.approveLeave(w.orgId, l);
      return l;
    },
    [key],
    (l) => setNotice(t("approved", { worker: name(l.workerId) })),
  );
  const reject = useApiMutation(
    async (l: LeaveRequest) => {
      await c.insights.rejectLeave(w.orgId, l, reason);
      return l;
    },
    [key],
    (l) => {
      setRejecting(null);
      setNotice(t("rejected", { worker: name(l.workerId) }));
    },
  );
  const rejectFields = useFieldErrors(reject.lastError);
  const canDecide = w.can("M12-06", true) && !!w.role && LEAVE_DECIDERS.has(w.role);
  return (
    <Card title={t("leave")} style={{ marginTop: 16 }}>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={approve.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("leave")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(l) => l.id}
        empty={t("noLeave")}
        columns={[
          { key: "worker", header: t("worker"), cell: (l) => name(l.workerId) },
          { key: "type", header: t("leaveType"), cell: (l) => t(`leave_${l.type}`) },
          { key: "period", header: t("period"), cell: (l) => t("periodValue", { start: formatDate(l.start, locale), end: formatDate(l.end, locale) }) },
          { key: "reason", header: t("reason"), cell: (l) => l.reason || "—" },
          { key: "status", header: t("status"), cell: (l) => <Badge tone={l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "danger" : "warning"}>{t(`status_${l.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (l) =>
              canDecide && l.status === "PENDING" ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  <Button size="small" onClick={() => approve.mutate(l)} aria-label={t("approveFor", { worker: name(l.workerId) })}>
                    {t("approve")}
                  </Button>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => {
                      reject.clearError();
                      setReason("");
                      setRejecting(l);
                    }}
                    aria-label={t("rejectFor", { worker: name(l.workerId) })}
                  >
                    {t("reject")}
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />
      <Dialog
        open={!!rejecting}
        title={t("rejectTitle", { worker: rejecting ? name(rejecting.workerId) : "" })}
        onClose={() => setRejecting(null)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setRejecting(null)}>
              {tc("cancel")}
            </Button>
            <Button variant="danger" busy={reject.isPending} onClick={() => rejecting && reject.mutate(rejecting)}>
              {t("reject")}
            </Button>
          </>
        }
      >
        <TextAreaField label={t("rejectReason")} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={rejectFields.reason} />
        <MutationError error={reject.lastError} inlineFields={["reason"]} orgId={w.orgId} />
      </Dialog>
    </Card>
  );
}
