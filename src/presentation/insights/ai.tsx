"use client";
import { useLocale, useTranslations } from "next-intl";
import { PagedTable } from "@/presentation/access/paged-table";
import { Badge, Card, PageHeader } from "@/presentation/design-system/components";
import { formatDate, money } from "@/presentation/format";
import { useContainer } from "@/presentation/hooks/use-container";
import { usePaged } from "@/presentation/hooks/use-paged";
import { useProjectPicker } from "@/presentation/operations/project-picker";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { FeatureDenial } from "./denied";

const SEVERITY_TONE = { LOW: "info", MEDIUM: "warning", HIGH: "danger", CRITICAL: "danger" } as const;

/** AI insights: budget anomalies (M9-01, read on the web) and delay prediction (M9-03, Business plan). */
export function InsightsAi() {
  const t = useTranslations("insights.ai");
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  if (!projectId) return empty;
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {picker}
      <Card title={t("anomalies")} style={{ marginTop: 16 }}>
        {w.can("M9-01") ? <Anomalies projectId={projectId} /> : <FeatureDenial feature="M9-01" />}
      </Card>
      <Card title={t("delayRisk")} style={{ marginTop: 16 }}>
        {w.can("M9-03") ? <DelayRisks projectId={projectId} /> : <FeatureDenial feature="M9-03" />}
      </Card>
    </>
  );
}

function Anomalies({ projectId }: { projectId: string }) {
  const t = useTranslations("insights.ai");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const paged = usePaged(["insights", w.orgId, "anomalies", projectId], (p) => c.insights.anomalies(projectId, p));
  return (
    <>
      <p className="ce-muted">{t("anomaliesHint")}</p>
      <PagedTable
        caption={t("anomalies")}
        paged={paged}
        orgId={w.orgId}
        rowKey={(a) => a.id}
        empty={t("noAnomalies")}
        columns={[
          { key: "date", header: t("detected"), cell: (a) => formatDate(a.detectedAt, locale) },
          { key: "description", header: t("description"), cell: (a) => a.description },
          { key: "severity", header: t("severity"), cell: (a) => <Badge tone={SEVERITY_TONE[a.severity]}>{t(`severity_${a.severity}`)}</Badge> },
          { key: "amount", header: t("amount"), numeric: true, cell: (a) => money(a.amount, locale) },
          { key: "status", header: t("status"), cell: (a) => <Badge tone={a.isResolved ? "success" : "warning"}>{t(a.isResolved ? "resolved" : "open")}</Badge> },
        ]}
      />
      {/* Resolving an anomaly is desktop-exclusive (M9-01 web_mode read): explained, never sold. */}
      <FeatureDenial feature="M9-01" write />
    </>
  );
}

function DelayRisks({ projectId }: { projectId: string }) {
  const t = useTranslations("insights.ai");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const paged = usePaged(["insights", w.orgId, "delay-risk", projectId], (p) => c.insights.delayRisks(projectId, p));
  return (
    <PagedTable
      caption={t("delayRisk")}
      paged={paged}
      orgId={w.orgId}
      rowKey={(r) => r.id}
      empty={t("noDelayRisk")}
      columns={[
        { key: "date", header: t("analysisDate"), cell: (r) => formatDate(r.analysisDate, locale) },
        { key: "score", header: t("score"), numeric: true, cell: (r) => `${Math.round(r.score * 100)} %` },
        { key: "days", header: t("delayDays"), numeric: true, cell: (r) => t("days", { count: r.delayDays }) },
      ]}
    />
  );
}
