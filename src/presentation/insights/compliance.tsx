"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { checklistProgress, expiryState } from "@/domain/insights/rules";
import { type ChecklistItem, type ComplianceChecklist, ITEM_STATUSES } from "@/domain/insights/types";
import { AsyncContent } from "@/presentation/access/async-content";
import { MutationError } from "@/presentation/access/mutation-error";
import { PagedTable } from "@/presentation/access/paged-table";
import { Alert, Badge, Card, PageHeader, ProgressBar } from "@/presentation/design-system/components";
import { DataTable } from "@/presentation/design-system/table";
import { formatDate, money, statusTone } from "@/presentation/format";
import { useApiMutation } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { FeatureDenial, today } from "./denied";

const ITEM_TONE = { PENDING: "warning", COMPLIANT: "success", NON_COMPLIANT: "danger", NA: "neutral" } as const;
const EXPIRY_TONE = { none: "neutral", expired: "danger", soon: "warning", valid: "success" } as const;

/** Public-procurement compliance: checklists per phase (M13-02) and bank guarantees (M13-06, M13-05 alerts). */
export function InsightsCompliance() {
  const t = useTranslations("insights.compliance");
  const w = useWorkspace();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {w.can("M13-02") && <Checklists />}
      {w.can("M13-06") && <Guarantees />}
    </>
  );
}

function Checklists() {
  const t = useTranslations("insights.compliance");
  const c = useContainer();
  const w = useWorkspace();
  const key = ["insights", w.orgId, "checklists"];
  const paged = usePaged(key, (p) => c.insights.checklists(w.orgId, p));
  const [notice, setNotice] = useState<string | null>(null);
  const set = useApiMutation(
    async (v: { checklist: ComplianceChecklist; item: ChecklistItem; status: string }) => {
      await c.insights.setItemStatus(w.orgId, v.checklist.id, v.item.id, v.status);
      return v;
    },
    [key],
    (v) => setNotice(t("itemUpdated", { item: v.item.description, status: t(`item_${v.status}`) })),
  );
  return (
    <section aria-labelledby="checklists-h">
      <h2 id="checklists-h">{t("checklists")}</h2>
      {notice && (
        <Alert tone="success" role="status">
          {notice}
        </Alert>
      )}
      <MutationError error={set.lastError} orgId={w.orgId} />
      <AsyncContent query={paged.query} orgId={w.orgId}>
        {(page) =>
          page.items.length === 0 ? (
            <p className="ce-muted">{t("noChecklists")}</p>
          ) : (
            <>
              {page.items.map((cl) => (
                <Checklist key={cl.id} checklist={cl} onSet={(item, status) => set.mutate({ checklist: cl, item, status })} />
              ))}
            </>
          )
        }
      </AsyncContent>
      {!w.can("M13-02", true) && <FeatureDenial feature="M13-02" write />}
    </section>
  );
}

function Checklist({ checklist, onSet }: { checklist: ComplianceChecklist; onSet: (item: ChecklistItem, status: string) => void }) {
  const t = useTranslations("insights.compliance");
  const w = useWorkspace();
  const project = w.ctx.projects.find((p) => p.id === checklist.projectId)?.name;
  const p = checklistProgress(checklist);
  const canEdit = w.can("M13-02", true);
  return (
    <Card title={checklist.title} headingLevel={3} style={{ marginTop: 16 }}>
      <p className="ce-muted">
        {t(`phase_${checklist.phase}`)}
        {project ? ` · ${project}` : ""} · <Badge tone={statusTone(checklist.status)}>{t(`status_${checklist.status}`)}</Badge>
      </p>
      {p.total > 0 && <ProgressBar value={(p.done / p.total) * 100} label={t("progress", { title: checklist.title })} tone={p.blocking ? "danger" : "info"} />}
      <p>{t("progressValue", { done: p.done, total: p.total })}</p>
      {p.blocking > 0 && (
        <Alert tone="danger" role="status">
          {t("blocking", { count: p.blocking })}
        </Alert>
      )}
      <DataTable
        caption={t("items", { title: checklist.title })}
        rows={checklist.items}
        rowKey={(i) => i.id}
        empty={t("noItems")}
        columns={[
          { key: "description", header: t("requirement"), cell: (i) => `${i.description}${i.mandatory ? ` (${t("mandatory")})` : ""}` },
          {
            key: "status",
            header: t("status"),
            cell: (i) =>
              canEdit ? (
                <select className="ce-select" aria-label={t("statusFor", { item: i.description })} value={i.status} onChange={(e) => onSet(i, e.target.value)}>
                  {ITEM_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`item_${s}`)}
                    </option>
                  ))}
                </select>
              ) : (
                <Badge tone={ITEM_TONE[i.status]}>{t(`item_${i.status}`)}</Badge>
              ),
          },
        ]}
      />
    </Card>
  );
}

function Guarantees() {
  const t = useTranslations("insights.compliance");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const paged = usePaged(["insights", w.orgId, "guarantees"], (p) => c.insights.guarantees(w.orgId, p));
  const alerts = w.can("M13-05");
  const now = today();
  const projectName = (id: string) => w.ctx.projects.find((p) => p.id === id)?.name ?? "—";
  return (
    <Card title={t("guarantees")} style={{ marginTop: 16 }}>
      <PagedTable
        caption={t("guarantees")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(g) => g.id}
        empty={t("noGuarantees")}
        columns={[
          { key: "reference", header: t("reference"), cell: (g) => `${t(`type_${g.type}`)} · ${g.reference || "—"}` },
          { key: "project", header: t("project"), cell: (g) => projectName(g.projectId) },
          { key: "bank", header: t("bank"), cell: (g) => g.bank || "—" },
          { key: "amount", header: t("amount"), numeric: true, cell: (g) => money(g.amount, locale) },
          { key: "expiry", header: t("expiry"), cell: (g) => formatDate(g.expiry, locale) },
          {
            key: "status",
            header: t("status"),
            cell: (g) => {
              const e = g.status === "ACTIVE" && alerts ? expiryState(g.expiry, now) : "none";
              return (
                <>
                  <Badge tone={statusTone(g.status)}>{t(`guarantee_${g.status}`)}</Badge> {e === "expired" || e === "soon" ? <Badge tone={EXPIRY_TONE[e]}>{t(`expiry_${e}`)}</Badge> : null}
                </>
              );
            },
          },
        ]}
      />
      <FeatureDenial feature="M13-06" write />
    </Card>
  );
}
