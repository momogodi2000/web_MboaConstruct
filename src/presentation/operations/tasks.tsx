"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { nextTaskStatuses } from "@/domain/operations/rules";
import { type ProjectTask, type TaskPriority, type TaskStatus } from "@/domain/operations/types";
import { MutationError, useFieldErrors } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, Card, PageHeader } from "@/presentation/design-system/components";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { formatDate, statusTone } from "@/presentation/format";
import { useApiMutation, useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { useProjectPicker } from "./project-picker";

const STATUSES: readonly TaskStatus[] = ["todo", "in_progress", "review", "done", "cancelled"];
const PRIORITIES: readonly TaskPriority[] = ["low", "medium", "high", "critical"];
/** Roles that update task progress on the web (WE §6.3, §6.4, §6.7). */
const UPDATERS = new Set(["CP", "ING", "TEC"]);

/** Project tasks: consultation (M3-03), status updates by the field team, creation by the project manager. */
/** Rows per page; 100 is the API maximum (a 500-task schedule is five pages). */
const PAGE_SIZES = [25, 50, 100] as const;

export function OperationsTasks() {
  const t = useTranslations("operations.tasks");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState(25);
  const [notice, setNotice] = useState<string | null>(null);
  const key = ["ops", w.orgId, "tasks", projectId, status, search, pageSize];
  const paged = usePaged(key, (p) => c.operations.tasks(projectId, p, status, search, pageSize));
  const canUpdate = !!w.role && UPDATERS.has(w.role);
  const move = useApiMutation(
    async (v: { task: ProjectTask; to: TaskStatus }) => {
      await c.operations.setTaskStatus(v.task, v.to);
      return v;
    },
    [["ops", w.orgId, "tasks"]],
    (v) => setNotice(t("moved", { name: v.task.name, status: t(`status_${v.to}`) })),
  );
  if (!projectId) return empty;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <div className="ce-row" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
        {picker}
        <SelectField
          label={t("filter")}
          value={status}
          onChange={(e) => {
            paged.setPage(1);
            setStatus(e.target.value);
          }}
          options={[{ value: "", label: t("all") }, ...STATUSES.map((s) => ({ value: s, label: t(`status_${s}`) }))]}
          style={{ maxWidth: 220 }}
        />
        <SelectField
          label={t("pageSize")}
          value={String(pageSize)}
          onChange={(e) => {
            paged.setPage(1);
            setPageSize(Number(e.target.value));
          }}
          options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
          style={{ maxWidth: 140 }}
        />
        <form
          role="search"
          className="ce-row"
          style={{ alignItems: "flex-end" }}
          onSubmit={(e) => {
            e.preventDefault();
            paged.setPage(1);
            setSearch(q);
          }}
        >
          <TextField label={t("search")} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="submit" variant="secondary">
            {t("searchAction")}
          </Button>
        </form>
      </div>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={move.lastError} orgId={w.orgId} />
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(x) => x.id}
        empty={t("none")}
        columns={[
          { key: "name", header: t("name"), cell: (x) => x.name },
          { key: "assignee", header: t("assignee"), cell: (x) => x.assigneeName || "—" },
          { key: "start", header: t("start"), cell: (x) => formatDate(x.plannedStart, locale) },
          { key: "end", header: t("end"), cell: (x) => formatDate(x.plannedEnd, locale) },
          { key: "progress", header: t("progress"), numeric: true, cell: (x) => `${x.completionPercent} %` },
          { key: "priority", header: t("priority"), cell: (x) => t(`priority_${x.priority}`) },
          { key: "status", header: t("status"), cell: (x) => <Badge tone={statusTone(x.status)}>{t(`status_${x.status}`)}</Badge> },
          {
            key: "actions",
            header: t("actions"),
            cell: (x) =>
              canUpdate ? (
                <div className="ce-row" style={{ gap: 8 }}>
                  {nextTaskStatuses(x).map((to) => (
                    <Button key={to} size="small" variant="secondary" onClick={() => move.mutate({ task: x, to })} aria-label={t("moveFor", { status: t(`status_${to}`), name: x.name })}>
                      {t(`status_${to}`)}
                    </Button>
                  ))}
                </div>
              ) : null,
          },
        ]}
      />
      {w.can("M3-01", true) && <NewTask projectId={projectId} onCreated={(name) => setNotice(t("created", { name }))} />}
    </>
  );
}

function NewTask({ projectId, onCreated }: { projectId: string; onCreated: (name: string) => void }) {
  const t = useTranslations("operations.tasks");
  const c = useContainer();
  const w = useWorkspace();
  const members = useApiQuery(["ops", w.orgId, "members", projectId], () => c.operations.members(projectId));
  const [form, setForm] = useState({ name: "", priority: "medium" as TaskPriority, plannedStart: "", plannedEnd: "", assigneeId: "" });
  const create = useApiMutation(() => c.operations.createTask(projectId, form), [["ops", w.orgId, "tasks"]], () => {
    onCreated(form.name.trim());
    setForm({ ...form, name: "" });
  });
  const fields = useFieldErrors(create.lastError);
  return (
    <Card title={t("new")} style={{ marginTop: 16 }}>
      <form
        className="ce-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(undefined);
        }}
      >
        <TextField label={t("name")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={fields.name} required />
        <SelectField label={t("priority")} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })} options={PRIORITIES.map((p) => ({ value: p, label: t(`priority_${p}`) }))} />
        <TextField label={t("start")} type="date" value={form.plannedStart} onChange={(e) => setForm({ ...form, plannedStart: e.target.value })} error={fields.planned_start} />
        <TextField label={t("end")} type="date" value={form.plannedEnd} onChange={(e) => setForm({ ...form, plannedEnd: e.target.value })} error={fields.planned_end} />
        <SelectField
          label={t("assignee")}
          value={form.assigneeId}
          onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}
          options={[{ value: "", label: t("unassigned") }, ...(members.data ?? []).map((m) => ({ value: m.userId, label: `${m.name} (${m.role})` }))]}
        />
        <MutationError error={create.lastError} inlineFields={["name", "planned_start", "planned_end"]} orgId={w.orgId} />
        <Button type="submit" busy={create.isPending}>
          {t("create")}
        </Button>
      </form>
    </Card>
  );
}
