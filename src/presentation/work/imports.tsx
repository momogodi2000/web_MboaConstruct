"use client";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { canCancel, canConfirm, extensionOf, isTerminal, previewCsv, progress, templateCsv, validateFile } from "@/domain/imports/rules";
import { type CsvPreview, type ImportJob, type ImportKind, type ImportTemplate } from "@/domain/imports/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, DefinitionList, PageHeader, ProgressBar } from "@/presentation/design-system/components";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { formatDateTime, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const mb = (bytes: number, locale: string) => new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 1 }).format(bytes / 1_048_576);

function saveText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Preview({ preview }: { preview: CsvPreview }) {
  const t = useTranslations("work.imports");
  return (
    <div className="ce-stack" style={{ gap: 8 }}>
      {preview.missingColumns.length > 0 && <Alert tone="danger">{t("missingColumns", { columns: preview.missingColumns.join(", ") })}</Alert>}
      {preview.unknownColumns.length > 0 && <Alert tone="warning">{t("unknownColumns", { columns: preview.unknownColumns.join(", ") })}</Alert>}
      {preview.risky.length > 0 && <Alert tone="warning">{t("formulaCells", { count: preview.risky.length, cells: preview.risky.slice(0, 5).map((r) => t("cell", r)).join(", ") })}</Alert>}
      <DataTable
        caption={t("previewCaption", { count: preview.rows.length })}
        columns={preview.header.map((h, j) => ({ key: `c${j}`, header: h || t("unnamed", { n: j + 1 }), cell: (r: readonly string[]) => r[j] ?? "" }))}
        rows={preview.rows}
        rowKey={(r) => preview.rows.indexOf(r).toString()}
      />
    </div>
  );
}

function JobCard({ job: initial, onDone }: { job: ImportJob; onDone: () => void }) {
  const t = useTranslations("work.imports");
  const c = useContainer();
  const w = useWorkspace();
  const key = ["work", w.orgId, "imports"];
  const q = useApiQuery([...key, "job", initial.id], () => c.imports.job(w.orgId, initial.id), {
    initialData: initial,
    refetchInterval: (query) => {
      const j = query.state.data;
      return j && !isTerminal(j) && j.status !== "VALIDATED" ? 1000 : false;
    },
  });
  const job = q.data ?? initial;
  const queryClient = useQueryClient();
  const done = isTerminal(job);
  // The history lists the job with its final counts once the server has finished with it.
  useEffect(() => {
    if (done) void queryClient.invalidateQueries({ queryKey: ["work", w.orgId, "imports", "history"] });
  }, [done, queryClient, w.orgId]);
  const confirm = useApiMutation(() => c.imports.confirm(w.orgId, job.id), [key]);
  const cancel = useApiMutation(() => c.imports.cancel(w.orgId, job.id), [key], onDone);
  const running = job.status === "VALIDATING" || job.status === "IMPORTING" || job.status === "UPLOADED";
  return (
    <Card title={t("jobTitle", { file: job.fileName })} headingLevel={3}>
      <div aria-live="polite" className="ce-stack" style={{ gap: 8 }}>
        <p style={{ margin: 0 }}>
          <Badge tone={statusTone(job.status)}>{t(`status_${job.status}`)}</Badge> {t(`statusHelp_${job.status}`)}
        </p>
        {running && <ProgressBar value={progress(job)} label={t(`status_${job.status}`)} />}
        <DefinitionList
          items={[
            [t("rowsTotal"), job.rowsTotal],
            [t("rowsValid"), job.rowsValid],
            [t("rowsInvalid"), job.rowsInvalid],
            ...(job.status === "COMPLETED" || job.status === "IMPORTING" ? ([[t("rowsImported"), job.rowsImported]] as const) : []),
          ]}
        />
      </div>
      {job.issues.length > 0 && (
        <DataTable
          caption={t("issuesCaption", { count: job.rowsInvalid })}
          columns={[
            { key: "row", header: t("row"), cell: (i) => i.row },
            { key: "column", header: t("column"), cell: (i) => i.column ?? "—" },
            { key: "message", header: t("problem"), cell: (i) => i.message },
          ]}
          rows={job.issues}
          rowKey={(i) => `${i.row}-${i.column}-${i.code}`}
        />
      )}
      <MutationError error={confirm.lastError ?? cancel.lastError} orgId={w.orgId} />
      <div className="ce-row" style={{ gap: 8, marginTop: 12 }}>
        {canConfirm(job) && (
          <Button busy={confirm.isPending} onClick={() => confirm.mutate(undefined)}>
            {job.rowsInvalid ? t("confirmValidOnly", { count: job.rowsValid }) : t("confirm", { count: job.rowsValid })}
          </Button>
        )}
        {canCancel(job) && (
          <Button variant="secondary" busy={cancel.isPending} onClick={() => cancel.mutate(undefined)}>
            {t("cancel")}
          </Button>
        )}
        {isTerminal(job) && (
          <Button variant="secondary" onClick={onDone}>
            {t("another")}
          </Button>
        )}
      </div>
    </Card>
  );
}

function Uploader({ templates }: { templates: ImportTemplate[] }) {
  const t = useTranslations("work.imports");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [kind, setKind] = useState<ImportKind>(templates[0]?.kind ?? "TASKS");
  const template = templates.find((x) => x.kind === kind) ?? templates[0]!;
  const [projectId, setProjectId] = useState(w.ctx.projects[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [job, setJob] = useState<ImportJob | null>(null);
  const upload = useApiMutation(() => c.imports.upload(w.orgId, template, file as File, projectId || null), [["work", w.orgId, "imports"]], setJob);
  const fields = useFieldErrors(upload.lastError);
  const local = file ? validateFile(file, template)[0]?.code : undefined;
  const fileError = local ? t(`file_${local}`, { max: mb(template.maxBytes, locale), formats: template.formats.join(", ") }) : fields.file;
  const reset = () => {
    setJob(null);
    setFile(null);
    setPreview(null);
    upload.clearError();
  };
  if (job) return <JobCard job={job} onDone={reset} />;
  return (
    <Card title={t("newImport")}>
      <form
        className="ce-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (file && !local) upload.mutate(undefined);
        }}
      >
        <SelectField
          label={t("kind")}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as ImportKind);
            setFile(null);
            setPreview(null);
          }}
          options={templates.map((x) => ({ value: x.kind, label: t(`kind_${x.kind}`) }))}
        />
        <DefinitionList
          items={[
            [t("formats"), template.formats.map((f) => `.${f}`).join(", ")],
            [t("limits"), t("limitsValue", { size: mb(template.maxBytes, locale), rows: template.maxRows })],
            [t("columns"), template.columns.map((col) => `${col.name}${col.required ? " *" : ""}`).join(" · ")],
          ]}
        />
        <div>
          <Button variant="ghost" size="small" onClick={() => saveText(`modele-${template.kind.toLowerCase()}.csv`, templateCsv(template))}>
            {t("downloadTemplate")}
          </Button>
        </div>
        {template.needsProject && (
          <SelectField label={t("project")} value={projectId} onChange={(e) => setProjectId(e.target.value)} options={w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))} error={fields.project ? t("projectRequired") : undefined} />
        )}
        <TextField
          key={kind}
          label={t("file")}
          type="file"
          accept={template.formats.map((f) => `.${f}`).join(",")}
          error={fileError}
          onChange={async (e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setPreview(null);
            upload.clearError();
            if (f && extensionOf(f.name) === "csv" && !validateFile(f, template).length) setPreview(previewCsv(await f.text(), template));
          }}
        />
        {preview && <Preview preview={preview} />}
        {file && !preview && !local && <p className="ce-small ce-muted">{t("noPreview")}</p>}
        <p className="ce-small ce-muted">{t("safety")}</p>
        <MutationError error={upload.lastError} inlineFields={["file", "project"]} orgId={w.orgId} />
        <Button type="submit" busy={upload.isPending} disabled={!file || !!local || (preview?.missingColumns.length ?? 0) > 0}>
          {t("upload")}
        </Button>
      </form>
    </Card>
  );
}

/** Import center: template, client-side checks and preview, server validation, then confirmation. */
export function ImportCenter() {
  const t = useTranslations("work.imports");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const key = ["work", w.orgId, "imports"];
  const templates = useApiQuery([...key, "templates"], () => c.imports.templates(w.orgId));
  const history = usePaged([...key, "history"], (p) => c.imports.jobs(w.orgId, p));
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <AsyncContent query={templates} orgId={w.orgId}>
        {(list) => (list.length ? <Uploader templates={list} /> : <Alert tone="info">{t("noTemplates")}</Alert>)}
      </AsyncContent>
      <h2>{t("history")}</h2>
      <PagedTable
        caption={t("history")}
        paged={history}
        orgId={w.orgId}
        rowKey={(j) => j.id}
        empty={t("noHistory")}
        columns={[
          { key: "file", header: t("file"), cell: (j) => j.fileName },
          { key: "kind", header: t("kind"), cell: (j) => t(`kind_${j.kind}`) },
          { key: "status", header: t("state"), cell: (j) => <Badge tone={statusTone(j.status)}>{t(`status_${j.status}`)}</Badge> },
          { key: "rows", header: t("rowsShort"), cell: (j) => t("rowsSummary", { valid: j.rowsValid, total: j.rowsTotal, imported: j.rowsImported }) },
          { key: "by", header: t("by"), cell: (j) => `${j.createdByName} · ${formatDateTime(j.createdAt, locale)}` },
        ]}
      />
    </>
  );
}
