"use client";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { storeys } from "@/domain/insights/rules";
import { AsyncContent } from "@/presentation/access/async-content";
import { PagedTable } from "@/presentation/access/paged-table";
import { Badge, Card, EmptyState, PageHeader } from "@/presentation/design-system/components";
import { SelectField } from "@/presentation/design-system/form";
import { DataTable } from "@/presentation/design-system/table";
import { statusTone } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { FeatureDenial } from "./denied";

/** three.js is code-split: it is downloaded only when a model is opened. */
const BimViewer = dynamic(() => import("./bim-viewer"), { ssr: false, loading: () => <p className="ce-muted">…</p> });

/** Light BIM (M10-01/M10-02): IFC models of the organization's projects, 3D view with storey isolation. */
export function InsightsBim() {
  const t = useTranslations("insights.bim");
  const c = useContainer();
  const w = useWorkspace();
  const files = useApiQuery(["insights", w.orgId, "bim-files"], () => c.insights.bimFiles());
  const [fileId, setFileId] = useState("");
  const projectName = (id: string) => w.ctx.projects.find((p) => p.id === id)?.name;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <AsyncContent query={files} orgId={w.orgId}>
        {(page) => {
          const models = page.items.filter((f) => f.format === "IFC" && projectName(f.projectId));
          const current = models.find((f) => f.id === fileId) ?? models[0];
          if (!current) return <EmptyState title={t("noModels")} />;
          return (
            <>
              <SelectField
                label={t("model")}
                value={current.id}
                onChange={(e) => setFileId(e.target.value)}
                options={models.map((f) => ({ value: f.id, label: `${projectName(f.projectId)} · ${f.filename}${f.isCurrent ? ` (${t("current")})` : ""}` }))}
                style={{ maxWidth: 480 }}
              />
              <p>
                <Badge tone={statusTone(current.status)}>{t(`processing_${current.status}`)}</Badge>
              </p>
              {current.status === "COMPLETED" ? <Model key={current.id} fileId={current.id} filename={current.filename} /> : <p className="ce-muted">{t("notProcessed")}</p>}
            </>
          );
        }}
      </AsyncContent>
      {/* Clash detection, section export and view snapshots stay in the desktop application. */}
      <FeatureDenial feature="M10-01" write />
    </>
  );
}

function Model({ fileId, filename }: { fileId: string; filename: string }) {
  const t = useTranslations("insights.bim");
  const c = useContainer();
  const w = useWorkspace();
  const all = useApiQuery(["insights", w.orgId, "bim-viewer", fileId], () => c.insights.viewerElements(fileId));
  const paged = usePaged(["insights", w.orgId, "bim-elements", fileId], (p) => c.insights.bimElements(fileId, p));
  const [storey, setStorey] = useState("");
  const elements = useMemo(() => all.data?.items ?? [], [all.data]);
  const levels = useMemo(() => storeys(elements), [elements]);
  const byStorey = useMemo(
    () =>
      levels.map((s) => {
        const inLevel = elements.filter((e) => e.storey === s);
        const types = [...new Set(inLevel.map((e) => e.type))];
        return { storey: s, count: inLevel.length, types: types.join(", ") };
      }),
    [elements, levels],
  );
  return (
    <>
      <Card title={t("viewer")} style={{ marginTop: 16 }}>
        <AsyncContent query={all} orgId={w.orgId}>
          {(page) => (
            <>
              <SelectField
                label={t("isolate")}
                value={storey}
                onChange={(e) => setStorey(e.target.value)}
                options={[{ value: "", label: t("allStoreys") }, ...levels.map((s) => ({ value: s, label: s }))]}
                style={{ maxWidth: 320 }}
              />
              <BimViewer elements={page.items} storey={storey} label={t("viewerLabel", { file: filename, count: page.items.length, storey: storey || t("allStoreys") })} />
              {page.count > page.items.length && <p className="ce-muted">{t("truncated", { shown: page.items.length, total: page.count })}</p>}
              <DataTable
                caption={t("storeys")}
                rows={storey ? byStorey.filter((s) => s.storey === storey) : byStorey}
                rowKey={(s) => s.storey}
                empty={t("noStoreys")}
                columns={[
                  { key: "storey", header: t("storey"), cell: (s) => s.storey },
                  { key: "count", header: t("count"), numeric: true, cell: (s) => s.count },
                  { key: "types", header: t("types"), cell: (s) => s.types },
                ]}
              />
            </>
          )}
        </AsyncContent>
      </Card>
      <Card title={t("elements")} style={{ marginTop: 16 }}>
        <PagedTable
          caption={t("elements")}
          paged={paged}
          orgId={w.orgId}
          rowKey={(e) => e.id}
          empty={t("noElements")}
          columns={[
            { key: "name", header: t("name"), cell: (e) => e.name || "—" },
            { key: "type", header: t("type"), cell: (e) => e.type },
            { key: "storey", header: t("storey"), cell: (e) => e.storey || "—" },
            { key: "guid", header: "GUID", cell: (e) => <code>{e.guid}</code> },
          ]}
        />
      </Card>
    </>
  );
}
