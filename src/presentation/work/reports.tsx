"use client";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useSyncExternalStore } from "react";
import { DATASETS, exportFileName, FORMATS, humanSize, isFinished, parseRecipients, pollDelay } from "@/domain/reports/rules";
import { type ExportDataset, type ExportFormat, type ExportJob, type ReportFrequency, type ReportLanguage, type ScheduledReport } from "@/domain/reports/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { ConfirmDialog } from "@/presentation/design-system/dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/presentation/design-system/form";
import { formatDateTime, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** The contract has no list of export jobs: the ones asked in this tab are kept for the session. */
const storageKey = (orgId: string) => `ce_exports_${orgId}`;
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
function readJobs(orgId: string): string {
  try {
    return sessionStorage.getItem(storageKey(orgId)) ?? memory.get(orgId) ?? "[]";
  } catch {
    return memory.get(orgId) ?? "[]";
  }
}
function useSessionJobs(orgId: string) {
  const raw = useSyncExternalStore(subscribe, () => readJobs(orgId), () => "[]");
  const ids = useMemo(() => {
    try {
      const v = JSON.parse(raw) as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);
  const add = (id: string) => {
    const next = JSON.stringify([id, ...ids.filter((x) => x !== id)].slice(0, 10));
    memory.set(orgId, next);
    try {
      sessionStorage.setItem(storageKey(orgId), next);
    } catch {
      /* private mode: the list lives in memory only */
    }
    listeners.forEach((l) => l());
  };
  return { ids, add };
}

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportRow({ id }: { id: string }) {
  const t = useTranslations("work.reports");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [attempt, setAttempt] = useState(0);
  const q = useApiQuery(["work", w.orgId, "export", id], () => c.reports.exportJob(id).finally(() => setAttempt((n) => n + 1)), {
    refetchInterval: (query) => (query.state.data ? pollDelay(query.state.data, attempt) : 1000),
  });
  const download = useApiMutation((job: ExportJob) => c.reports.download(job.id).then((blob) => save(exportFileName(job), blob)));
  const job = q.data;
  if (!job) return <li className="ce-small ce-muted">{t("loadingJob")}</li>;
  return (
    <li className="ce-row" style={{ gap: 8, flexWrap: "wrap" }}>
      <Badge tone={statusTone(job.status)}>{t(`status_${job.status}`)}</Badge>
      <span>{(DATASETS as readonly string[]).includes(job.reportType) ? t(`dataset_${job.reportType}`) : job.reportType}</span>
      <span className="ce-small ce-muted">
        {[job.format ? job.format.toUpperCase() : null, formatDateTime(job.createdAt, locale), isFinished(job) ? humanSize(job.fileSizeBytes, locale) : null].filter(Boolean).join(" · ")}
      </span>
      {job.status === "COMPLETED" && (
        <Button size="small" variant="secondary" busy={download.isPending} onClick={() => download.mutate(job)} aria-label={t("downloadFor", { name: t(`dataset_${job.reportType}`) })}>
          {t("download")}
        </Button>
      )}
      {job.status === "FAILED" && <span className="ce-field__error">{job.errorMessage || t("failed")}</span>}
      <MutationError error={download.lastError} orgId={w.orgId} />
    </li>
  );
}

function Exports() {
  const t = useTranslations("work.reports");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const jobs = useSessionJobs(w.orgId);
  const [form, setForm] = useState({ dataset: "portfolio_summary" as ExportDataset, format: "xlsx" as ExportFormat, language: (locale === "en" ? "en" : "fr") as ReportLanguage, projectId: "" });
  const request = useApiMutation(() => c.reports.requestExport(w.orgId, { ...form, projectId: form.projectId || null }), [], (job) => jobs.add(job.id));
  return (
    <Card title={t("exportTitle")}>
      <p className="ce-small ce-muted">{t("exportIntro")}</p>
      <form
        className="ce-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          request.mutate(undefined);
        }}
      >
        <SelectField label={t("dataset")} value={form.dataset} onChange={(e) => setForm({ ...form, dataset: e.target.value as ExportDataset })} options={DATASETS.map((d) => ({ value: d, label: t(`dataset_${d}`) }))} />
        <SelectField label={t("project")} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} options={[{ value: "", label: t("allProjects") }, ...w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))]} />
        <SelectField label={t("format")} value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value as ExportFormat })} options={FORMATS.map((f) => ({ value: f, label: t(`format_${f}`) }))} />
        <SelectField label={t("language")} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as ReportLanguage })} options={(["fr", "en"] as const).map((l) => ({ value: l, label: t(`language_${l}`) }))} />
        <MutationError error={request.lastError} orgId={w.orgId} />
        <Button type="submit" busy={request.isPending}>
          {t("requestExport")}
        </Button>
      </form>
      <h3>{t("recentExports")}</h3>
      {jobs.ids.length ? (
        <ul aria-live="polite" aria-label={t("recentExports")} style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
          {jobs.ids.map((id) => (
            <ExportRow key={id} id={id} />
          ))}
        </ul>
      ) : (
        <p className="ce-small ce-muted">{t("noExports")}</p>
      )}
    </Card>
  );
}

function Schedules() {
  const t = useTranslations("work.reports");
  const tc = useTranslations("common");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["work", w.orgId, "schedules"];
  const paged = usePaged(key, (p) => c.reports.schedules(p));
  const empty = { name: "", projectId: "", frequency: "MONTHLY" as ReportFrequency, language: (locale === "en" ? "en" : "fr") as ReportLanguage, recipients: "", isActive: true };
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ScheduledReport | null>(null);
  const create = useApiMutation(() => c.reports.createSchedule(w.orgId, { ...form, projectId: form.projectId || null, recipients: parseRecipients(form.recipients) }), [key], (r) => {
    setForm(empty);
    setNotice(t("scheduleCreated", { name: r.name }));
  });
  const fields = useFieldErrors(create.lastError);
  const toggle = useApiMutation((r: ScheduledReport) => c.reports.setActive(r.id, !r.isActive), [key]);
  const remove = useApiMutation((r: ScheduledReport) => c.reports.deleteSchedule(r.id).then(() => r), [key], (r) => {
    setRemoving(null);
    setNotice(t("scheduleDeleted", { name: r.name }));
  });
  const canWrite = w.can("M14-06", true);
  const project = (id: string | null) => (id ? (w.ctx.projects.find((p) => p.id === id)?.name ?? "—") : t("allProjects"));
  return (
    <Card title={t("schedulesTitle")} style={{ marginTop: 16 }}>
      <p className="ce-small ce-muted">{t("schedulesIntro")}</p>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={toggle.lastError ?? remove.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("schedulesTitle")}
        paged={{ ...paged, query: { ...paged.query, data: paged.query.data && { ...paged.query.data, items: paged.query.data.items.filter((r) => r.organizationId === w.orgId) } } }}
        orgId={w.orgId}
        rowKey={(r) => r.id}
        empty={t("noSchedules")}
        columns={[
          { key: "name", header: t("name"), cell: (r) => r.name },
          { key: "project", header: t("project"), cell: (r) => project(r.projectId) },
          { key: "frequency", header: t("frequency"), cell: (r) => t(`frequency_${r.frequency}`) },
          { key: "recipients", header: t("recipients"), cell: (r) => r.recipients.join(", ") || "—" },
          { key: "last", header: t("lastSent"), cell: (r) => r.lastSentPeriod || "—" },
          { key: "state", header: t("state"), cell: (r) => <Badge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? t("active") : t("paused")}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (r) =>
              canWrite ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  <Button size="small" variant="secondary" busy={toggle.isPending && toggle.variables?.id === r.id} onClick={() => toggle.mutate(r)} aria-label={t(r.isActive ? "pauseFor" : "resumeFor", { name: r.name })}>
                    {r.isActive ? t("pause") : t("resume")}
                  </Button>
                  <Button size="small" variant="danger" onClick={() => setRemoving(r)} aria-label={t("deleteFor", { name: r.name })}>
                    {t("delete")}
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />
      {canWrite && (
        <form
          className="ce-form"
          noValidate
          style={{ marginTop: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            create.mutate(undefined);
          }}
        >
          <h3 style={{ margin: 0 }}>{t("newSchedule")}</h3>
          <TextField label={t("name")} value={form.name} maxLength={200} onChange={(e) => setForm({ ...form, name: e.target.value })} error={fields.name ? t("nameRequired") : undefined} required />
          <SelectField label={t("project")} value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })} options={[{ value: "", label: t("allProjects") }, ...w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))]} />
          <SelectField label={t("frequency")} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as ReportFrequency })} options={(["WEEKLY", "MONTHLY"] as const).map((f) => ({ value: f, label: t(`frequency_${f}`) }))} />
          <SelectField label={t("language")} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as ReportLanguage })} options={(["fr", "en"] as const).map((l) => ({ value: l, label: t(`language_${l}`) }))} />
          <TextAreaField label={t("recipients")} hint={t("recipientsHint")} rows={2} value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })} error={fields.recipient_emails ? t("recipientsInvalid") : undefined} required />
          <CheckboxField label={t("activeNow")} checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
          <MutationError error={create.lastError} inlineFields={["name", "recipient_emails"]} orgId={w.orgId} />
          <Button type="submit" busy={create.isPending}>
            {t("createSchedule")}
          </Button>
        </form>
      )}
      <ConfirmDialog
        open={!!removing}
        title={t("deleteTitle")}
        message={t("deleteMessage", { name: removing?.name ?? "" })}
        confirmLabel={t("delete")}
        cancelLabel={tc("cancel")}
        danger
        busy={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onCancel={() => setRemoving(null)}
      />
    </Card>
  );
}

/** Reports: on-demand exports (M14-07) and scheduled e-mail reports (M14-06). */
export function ReportCenter() {
  const t = useTranslations("work.reports");
  const w = useWorkspace();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {w.can("M14-07") ? <Exports /> : <Alert tone="info">{t("noExportRight")}</Alert>}
      {w.can("M14-06") && <Schedules />}
    </>
  );
}

