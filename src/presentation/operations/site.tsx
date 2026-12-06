"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { reportActions } from "@/domain/operations/rules";
import { type DailyReport, type IncidentType, type Severity, type Weather } from "@/domain/operations/types";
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

const WEATHER: readonly Weather[] = ["CLEAR", "CLOUDY", "RAINY", "STORMY", "HARMATTAN"];
const TYPES: readonly IncidentType[] = ["accident", "near_miss", "property_damage", "environmental", "security", "other"];
const SEVERITIES: readonly Severity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
/** Roles that review daily reports (project management side). */
const REVIEWERS = new Set(["CP", "ING"]);
const today = () => new Date().toISOString().slice(0, 10);

/** Site diary (M4-01) and HSE incidents (M4-17) for one project. */
export function OperationsSite() {
  const t = useTranslations("operations.site");
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  const [notice, setNotice] = useState<string | null>(null);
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
      {w.can("M4-01") && <Reports projectId={projectId} onNotice={setNotice} />}
      {w.can("M4-17") && <Incidents projectId={projectId} onNotice={setNotice} />}
    </>
  );
}

function Reports({ projectId, onNotice }: { projectId: string; onNotice: (s: string) => void }) {
  const t = useTranslations("operations.site");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["ops", w.orgId, "reports", projectId];
  const paged = usePaged(key, (p) => c.operations.reports(projectId, p));
  const canReview = !!w.role && REVIEWERS.has(w.role);
  const act = useApiMutation(
    (v: { r: DailyReport; action: "submit" | "approve" }) => (v.action === "submit" ? c.operations.submitReport(projectId, v.r) : c.operations.approveReport(projectId, v.r)),
    [key],
    (r) => onNotice(t("reportUpdated", { number: r.number || formatDate(r.date, locale) })),
  );
  const [rejecting, setRejecting] = useState<DailyReport | null>(null);
  const [reason, setReason] = useState("");
  const reject = useApiMutation((r: DailyReport) => c.operations.rejectReport(projectId, r, reason), [key], (r) => {
    setRejecting(null);
    onNotice(t("reportUpdated", { number: r.number }));
  });
  const rejectFields = useFieldErrors(reject.lastError);
  const [form, setForm] = useState({ date: today(), weather: "CLEAR" as Weather, worksSummary: "", problems: "" });
  const create = useApiMutation(() => c.operations.createReport(projectId, form), [key], (r) => {
    onNotice(t("reportCreated", { date: formatDate(r.date, locale) }));
    setForm({ ...form, worksSummary: "", problems: "" });
  });
  const fields = useFieldErrors(create.lastError);
  return (
    <Card title={t("reports")} style={{ marginTop: 16 }}>
      <MutationError error={act.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("reports")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(r) => r.id}
        empty={t("noReports")}
        columns={[
          { key: "number", header: t("number"), cell: (r) => <code>{r.number || "—"}</code> },
          { key: "date", header: t("date"), cell: (r) => formatDate(r.date, locale) },
          { key: "weather", header: t("weather"), cell: (r) => (r.weather ? t(`weather_${r.weather}`) : "—") },
          { key: "status", header: t("status"), cell: (r) => <Badge tone={statusTone(r.status)}>{t(`report_${r.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (r) => {
              const a = reportActions(r);
              const label = r.number || formatDate(r.date, locale);
              return (
                <div className="ce-row" style={{ gap: 8 }}>
                  {a.submit && w.can("M4-01", true) && (
                    <Button size="small" onClick={() => act.mutate({ r, action: "submit" })} aria-label={t("submitFor", { number: label })}>
                      {t("submit")}
                    </Button>
                  )}
                  {a.review && canReview && (
                    <>
                      <Button size="small" onClick={() => act.mutate({ r, action: "approve" })} aria-label={t("approveFor", { number: label })}>
                        {t("approve")}
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        onClick={() => {
                          reject.clearError();
                          setReason("");
                          setRejecting(r);
                        }}
                        aria-label={t("rejectFor", { number: label })}
                      >
                        {t("reject")}
                      </Button>
                    </>
                  )}
                </div>
              );
            },
          },
        ]}
      />
      {w.can("M4-01", true) && (
        <form
          className="ce-form"
          style={{ marginTop: 16 }}
          noValidate
          aria-label={t("newReport")}
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(undefined);
          }}
        >
          <h3 style={{ margin: 0 }}>{t("newReport")}</h3>
          <TextField label={t("date")} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} error={fields.report_date} />
          <SelectField label={t("weather")} value={form.weather} onChange={(e) => setForm({ ...form, weather: e.target.value as Weather })} options={WEATHER.map((x) => ({ value: x, label: t(`weather_${x}`) }))} />
          <TextAreaField label={t("works")} rows={3} value={form.worksSummary} onChange={(e) => setForm({ ...form, worksSummary: e.target.value })} error={fields.works_summary} />
          <TextAreaField label={t("problems")} rows={2} value={form.problems} onChange={(e) => setForm({ ...form, problems: e.target.value })} />
          <p className="ce-small ce-muted">{t("diaryNote")}</p>
          <MutationError error={create.lastError} inlineFields={["report_date", "works_summary"]} orgId={w.orgId} />
          <Button type="submit" busy={create.isPending}>
            {t("createReport")}
          </Button>
        </form>
      )}
      <Dialog
        open={!!rejecting}
        title={t("rejectTitle", { number: rejecting?.number ?? "" })}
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
        <TextAreaField label={t("reason")} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={rejectFields.reason} />
        <MutationError error={reject.lastError} inlineFields={["reason"]} orgId={w.orgId} />
      </Dialog>
    </Card>
  );
}

function Incidents({ projectId, onNotice }: { projectId: string; onNotice: (s: string) => void }) {
  const t = useTranslations("operations.site");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["ops", w.orgId, "incidents", projectId];
  const paged = usePaged(key, (p) => c.operations.incidents(projectId, p));
  const [form, setForm] = useState({ date: today(), type: "near_miss" as IncidentType, severity: "LOW" as Severity, description: "", immediateActions: "" });
  const create = useApiMutation(() => c.operations.declareIncident(projectId, form), [key], () => {
    onNotice(t("incidentCreated"));
    setForm({ ...form, description: "", immediateActions: "" });
  });
  const fields = useFieldErrors(create.lastError);
  return (
    <Card title={t("incidents")} style={{ marginTop: 16 }}>
      <PagedTable
        caption={t("incidents")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(i) => i.id}
        empty={t("noIncidents")}
        columns={[
          { key: "date", header: t("date"), cell: (i) => formatDate(i.date, locale) },
          { key: "type", header: t("type"), cell: (i) => t(`type_${i.type}`) },
          { key: "severity", header: t("severity"), cell: (i) => <Badge tone={i.severity === "HIGH" || i.severity === "CRITICAL" ? "danger" : i.severity === "MEDIUM" ? "warning" : "neutral"}>{t(`severity_${i.severity}`)}</Badge> },
          { key: "description", header: t("description"), cell: (i) => i.description },
          { key: "state", header: t("state"), cell: (i) => (i.isResolved ? t("resolved") : t("open")) },
        ]}
      />
      {w.can("M4-17", true) && (
        <form
          className="ce-form"
          style={{ marginTop: 16 }}
          noValidate
          aria-label={t("newIncident")}
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(undefined);
          }}
        >
          <h3 style={{ margin: 0 }}>{t("newIncident")}</h3>
          <TextField label={t("date")} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} error={fields.incident_date} />
          <SelectField label={t("type")} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as IncidentType })} options={TYPES.map((x) => ({ value: x, label: t(`type_${x}`) }))} />
          <SelectField label={t("severity")} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })} options={SEVERITIES.map((x) => ({ value: x, label: t(`severity_${x}`) }))} />
          <TextAreaField label={t("description")} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={fields.description} />
          <TextAreaField label={t("immediate")} rows={2} value={form.immediateActions} onChange={(e) => setForm({ ...form, immediateActions: e.target.value })} />
          <MutationError error={create.lastError} inlineFields={["incident_date", "description"]} orgId={w.orgId} />
          <Button type="submit" variant="danger" busy={create.isPending}>
            {t("declare")}
          </Button>
        </form>
      )}
    </Card>
  );
}
