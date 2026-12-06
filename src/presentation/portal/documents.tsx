"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { canStamp, STAMPS } from "@/domain/collaboration/rules";
import { type ProjectDocument, type Stamp } from "@/domain/collaboration/types";
import { MutationError } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Button, PageHeader } from "@/presentation/design-system/components";
import { Dialog } from "@/presentation/design-system/dialog";
import { SelectField, TextField } from "@/presentation/design-system/form";
import { formatDateTime, statusTone } from "@/presentation/format";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

const size = (b: number | null) => (b === null ? "" : b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1000))} Ko`);

/** Hook shared by the documents page and the approvals page: one stamp dialog. */
export function useStampDialog(onDone: (d: ProjectDocument) => void) {
  const t = useTranslations("portal.documents");
  const tc = useTranslations("common");
  const c = useContainer();
  const w = useWorkspace();
  const [target, setTarget] = useState<ProjectDocument | null>(null);
  const [stamp, setStamp] = useState<Stamp>("APPROVED");
  const save = useApiMutation((v: { d: ProjectDocument; stamp: Stamp }) => c.collaboration.stampDocument(v.d.id, v.stamp), [["portal", w.orgId]], (d) => {
    setTarget(null);
    onDone(d);
  });
  const open = (d: ProjectDocument) => {
    save.clearError();
    setStamp("APPROVED");
    setTarget(d);
  };
  const dialog = (
    <Dialog
      open={!!target}
      title={t("stampTitle", { title: target?.title ?? "" })}
      onClose={() => setTarget(null)}
      actions={
        <>
          <Button variant="secondary" onClick={() => setTarget(null)}>
            {tc("cancel")}
          </Button>
          <Button busy={save.isPending} variant={stamp === "REJECTED" ? "danger" : "primary"} onClick={() => target && save.mutate({ d: target, stamp })}>
            {t("applyStamp")}
          </Button>
        </>
      }
    >
      <SelectField label={t("stamp")} value={stamp} onChange={(e) => setStamp(e.target.value as Stamp)} options={STAMPS.map((s) => ({ value: s, label: t(`stamp_${s}`) }))} />
      <MutationError error={save.lastError} orgId={w.orgId} />
    </Dialog>
  );
  return { open, dialog, canStampHere: w.can("M5-07", true) };
}

/** Project documents shared with the user (M5-01, M5-03); review stamps for approvers (M5-07). */
export function PortalDocuments() {
  const t = useTranslations("portal.documents");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const paged = usePaged(["portal", w.orgId, "documents", search], (p) => c.collaboration.documents(p, search));
  const stamp = useStampDialog((d) => setNotice(t("stamped", { title: d.title })));
  return (
    <>
      <PageHeader title={t("title")} description={w.isGuest ? t("introGuest") : t("intro")} />
      <form
        role="search"
        className="ce-row"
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
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <PagedTable
        caption={t("caption")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(d) => d.id}
        empty={t("none")}
        columns={[
          { key: "number", header: t("number"), cell: (d) => <code>{[d.number, d.revision && `rév. ${d.revision}`].filter(Boolean).join(" ")}</code> },
          { key: "title", header: t("docTitle"), cell: (d) => (d.isConfidential ? `${d.title} · ${t("confidential")}` : d.title) },
          { key: "folder", header: t("folder"), cell: (d) => d.folderName || d.categoryName || "—" },
          { key: "status", header: t("status"), cell: (d) => <Badge tone={statusTone(d.status)}>{t(`status_${d.status}`)}</Badge> },
          { key: "stamp", header: t("stamp"), cell: (d) => (d.stamp ? <Badge tone={statusTone(d.stamp)}>{t(`stamp_${d.stamp}`)}</Badge> : "—") },
          { key: "file", header: t("file"), cell: (d) => (d.fileName ? `${d.fileName} ${size(d.sizeBytes)}`.trim() : "—") },
          { key: "updated", header: t("updated"), cell: (d) => formatDateTime(d.updatedAt, locale) },
          {
            key: "actions",
            header: t("actions"),
            cell: (d) =>
              stamp.canStampHere && canStamp(d) ? (
                <Button size="small" variant="secondary" onClick={() => stamp.open(d)} aria-label={t("stampFor", { title: d.title })}>
                  {t("stampAction")}
                </Button>
              ) : null,
          },
        ]}
      />
      {stamp.dialog}
    </>
  );
}
