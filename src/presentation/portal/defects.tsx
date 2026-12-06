"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { DEFECT_SEVERITIES, isOpenDefect, isResponseLate, isUnderWarranty, warrantyDaysLeft } from "@/domain/handover/rules";
import { type Defect, type DefectInput, type DefectStatus, type Warranty } from "@/domain/handover/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate, formatDateTime, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const today = () => new Date().toISOString().slice(0, 10);
const severityTone = { MINOR: "info", MAJOR: "warning", CRITICAL: "danger" } as const;

function ReportForm({ warranties, onDone }: { warranties: readonly Warranty[]; onDone: (d: Defect) => void }) {
  const t = useTranslations("handover");
  const c = useContainer();
  const w = useWorkspace();
  const open = warranties.filter((x) => isUnderWarranty(x, today()));
  const [form, setForm] = useState<DefectInput>({ projectId: open[0]?.projectId ?? "", title: "", description: "", location: "", severity: "MINOR" });
  const report = useApiMutation(() => c.handover.report(w.orgId, form, warranties), [["handover", w.orgId]], (d) => {
    setForm({ ...form, title: "", description: "", location: "", severity: "MINOR" });
    onDone(d);
  });
  const fields = useFieldErrors(report.lastError);
  const set = (k: keyof DefectInput, v: string) => setForm({ ...form, [k]: v });
  if (!open.length) return <Alert tone="info">{t("noWarranty")}</Alert>;
  return (
    <form
      className="ce-stack"
      noValidate
      aria-label={t("reportTitle")}
      onSubmit={(e) => {
        e.preventDefault();
        report.mutate(undefined);
      }}
    >
      <SelectField label={t("project")} value={form.projectId} onChange={(e) => set("projectId", e.target.value)} options={open.map((x) => ({ value: x.projectId, label: x.projectName }))} error={fields.project ? t("projectInvalid") : undefined} />
      <TextField label={t("defectTitle")} required maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} error={fields.title ? t("titleRequired") : undefined} />
      <TextField label={t("location")} required hint={t("locationHint")} value={form.location} onChange={(e) => set("location", e.target.value)} error={fields.location ? t("locationRequired") : undefined} />
      <SelectField label={t("severity")} value={form.severity} onChange={(e) => set("severity", e.target.value)} options={DEFECT_SEVERITIES.map((s) => ({ value: s, label: t(`severity_${s}`) }))} hint={t("severityHint")} />
      <TextAreaField label={t("description")} required rows={4} maxLength={5000} value={form.description} onChange={(e) => set("description", e.target.value)} error={fields.description ? t("descriptionRequired") : undefined} />
      <MutationError error={report.lastError} inlineFields={["project", "title", "location", "description"]} orgId={w.orgId} />
      <div>
        <Button type="submit" busy={report.isPending}>
          {t("send")}
        </Button>
      </div>
    </form>
  );
}

function DefectActions({ defect, onMoved }: { defect: Defect; onMoved: (d: Defect) => void }) {
  const t = useTranslations("handover");
  const c = useContainer();
  const w = useWorkspace();
  const [note, setNote] = useState("");
  const move = useApiMutation((to: DefectStatus) => c.handover.move(w.orgId, defect, to, note), [["handover", w.orgId]], (d) => {
    setNote("");
    onMoved(d);
  });
  const fields = useFieldErrors(move.lastError);
  if (!defect.allowedTransitions.length) return <span className="ce-small ce-muted">{defect.resolutionNote || "—"}</span>;
  return (
    <div className="ce-stack" style={{ gap: 6 }}>
      <TextField label={t("noteFor", { reference: defect.reference })} value={note} onChange={(e) => setNote(e.target.value)} error={fields.note ? t("noteRequired") : undefined} />
      <div className="ce-row" style={{ gap: 4, flexWrap: "wrap" }}>
        {defect.allowedTransitions.map((to) => (
          <Button key={to} size="small" variant={to === "REJECTED" ? "danger" : "secondary"} busy={move.isPending && move.variables === to} onClick={() => move.mutate(to)} aria-label={t("moveFor", { action: t(`action_${to}`), reference: defect.reference })}>
            {t(`action_${to}`)}
          </Button>
        ))}
      </div>
      <MutationError error={move.lastError} inlineFields={["note"]} orgId={w.orgId} />
    </div>
  );
}

/**
 * Handover and warranty: the client reports defects during the warranty period of the works
 * handed over; the contractor answers within the response time the server states. The status
 * changes offered are the server's.
 */
export function DefectPortal() {
  const t = useTranslations("handover");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["handover", w.orgId];
  const warranties = useApiQuery([...key, "warranties"], () => c.handover.warranties(w.orgId));
  const [scope, setScope] = useState<"open" | "all">("open");
  const paged = usePaged([...key, "defects", scope], (p) => c.handover.defects(w.orgId, p, scope));
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <AsyncContent query={warranties} orgId={w.orgId}>
        {(list) => (
          <>
            <Card title={t("warranties")}>
              <DataTable
                caption={t("warranties")}
                rows={list}
                rowKey={(x) => x.projectId}
                empty={t("noHandover")}
                columns={[
                  { key: "project", header: t("project"), cell: (x) => x.projectName },
                  { key: "handover", header: t("handoverDate"), cell: (x) => formatDate(x.handoverDate, locale) },
                  {
                    key: "ends",
                    header: t("warrantyEnds"),
                    cell: (x) => {
                      const left = warrantyDaysLeft(x, today());
                      return (
                        <>
                          {formatDate(x.warrantyEndsAt, locale)}{" "}
                          {isUnderWarranty(x, today()) ? <Badge tone={left <= 30 ? "warning" : "success"}>{t("daysLeft", { n: left })}</Badge> : <Badge tone="neutral">{t("ended")}</Badge>}
                        </>
                      );
                    },
                  },
                  { key: "retention", header: t("retention"), cell: (x) => formatDate(x.retentionReleaseOn, locale) },
                ]}
              />
            </Card>
            {w.can("M13-02", true) && (
              <Card title={t("reportTitle")}>
                <ReportForm warranties={list} onDone={(d) => setNotice(t("reported", { reference: d.reference }))} />
              </Card>
            )}
          </>
        )}
      </AsyncContent>
      <div className="ce-row" role="group" aria-label={t("scope")} style={{ gap: 8, margin: "16px 0 8px" }}>
        {(["open", "all"] as const).map((s) => (
          <Button key={s} size="small" variant={scope === s ? "primary" : "secondary"} aria-pressed={scope === s} onClick={() => setScope(s)}>
            {t(`scope_${s}`)}
          </Button>
        ))}
      </div>
      <PagedTable
        caption={t(`caption_${scope}`)}
        paged={paged}
        orgId={w.orgId}
        rowKey={(d) => d.id}
        empty={t("none")}
        columns={[
          { key: "ref", header: t("reference"), cell: (d) => <code>{d.reference}</code> },
          {
            key: "title",
            header: t("defectTitle"),
            cell: (d) => (
              <>
                <span>{d.title}</span>
                <br />
                <span className="ce-small ce-muted">
                  {d.projectName} · {d.location}
                </span>
              </>
            ),
          },
          { key: "severity", header: t("severity"), cell: (d) => <Badge tone={severityTone[d.severity]}>{t(`severity_${d.severity}`)}</Badge> },
          { key: "reported", header: t("reportedBy"), cell: (d) => `${d.reportedByName} · ${formatDateTime(d.reportedAt, locale)}` },
          {
            key: "status",
            header: t("status"),
            cell: (d) => (
              <>
                <Badge tone={statusTone(d.status)}>{t(`status_${d.status}`)}</Badge>
                {isResponseLate(d) && (
                  <>
                    {" "}
                    <Badge tone="danger">{t("responseLate")}</Badge>
                  </>
                )}
                {!isOpenDefect(d) && d.resolutionNote && <p className="ce-small" style={{ margin: "4px 0 0" }}>{d.resolutionNote}</p>}
              </>
            ),
          },
          { key: "act", header: t("actions"), cell: (d) => <DefectActions defect={d} onMoved={(x) => setNotice(t("moved", { reference: x.reference, status: t(`status_${x.status}`) }))} /> },
        ]}
      />
    </>
  );
}
