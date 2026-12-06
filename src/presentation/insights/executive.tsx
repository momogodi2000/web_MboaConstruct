"use client";
import { useLocale, useTranslations } from "next-intl";
import { AsyncContent } from "@/presentation/access/async-content";
import { Badge, Card, KpiCard, PageHeader, ProgressBar } from "@/presentation/design-system/components";
import { DataTable } from "@/presentation/design-system/table";
import { money, statusTone } from "@/presentation/format";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useProjectPicker } from "@/presentation/operations/project-picker";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { FeatureDenial } from "./denied";
import { SCurveChart } from "./s-curve-chart";

const n = (v: number | null, locale: string) => (v === null ? "—" : v.toLocaleString(locale));

/** Executive reporting: portfolio (M14-03/04), single-project dashboard (M14-01), S-curve (M14-02), risk matrix (M14-05). */
export function InsightsExecutive() {
  const t = useTranslations("insights.executive");
  const w = useWorkspace();
  const { projectId, picker, empty } = useProjectPicker();
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {w.can("M14-03") && <Portfolio />}
      <h2 style={{ marginTop: 24 }}>{t("project")}</h2>
      {projectId ? (
        <>
          {picker}
          {w.can("M14-01") ? <Dashboard projectId={projectId} /> : <FeatureDenial feature="M14-01" />}
          <Card title={t("curve")} style={{ marginTop: 16 }}>
            {w.can("M14-02") ? <Curve projectId={projectId} /> : <FeatureDenial feature="M14-02" />}
          </Card>
        </>
      ) : (
        empty
      )}
    </>
  );
}

function Portfolio() {
  const t = useTranslations("insights.executive");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const query = useApiQuery(["insights", w.orgId, "portfolio"], () => c.insights.portfolio(w.orgId));
  return (
    <Card title={t("portfolio")}>
      <AsyncContent query={query} orgId={w.orgId}>
        {(k) => (
          <>
            <div className="ce-grid ce-grid--wide">
              <KpiCard label={t("projects")} value={k.totalProjects} hint={t("active", { count: k.activeProjects })} />
              {w.can("M14-04") && (
                <>
                  <KpiCard label={t("onTrack")} value={k.onTrack} />
                  <KpiCard label={t("late")} value={k.late} />
                  <KpiCard label={t("overBudget")} value={k.overBudget} />
                </>
              )}
              <KpiCard label={t("budget")} value={money(k.totalBudget, locale)} hint={t("spent", { amount: money(k.totalActual, locale) })} />
            </div>
            {k.utilizationPercent !== null && <ProgressBar value={k.utilizationPercent} label={t("utilization")} tone={k.utilizationPercent >= 90 ? "danger" : k.utilizationPercent >= 80 ? "warning" : "info"} />}
            <DataTable
              caption={t("portfolioTable")}
              rows={k.projects}
              rowKey={(p) => p.id}
              empty={t("noProjects")}
              columns={[
                { key: "name", header: t("projectName"), cell: (p) => `${p.code} · ${p.name}` },
                { key: "health", header: t("health"), cell: (p) => <Badge tone={statusTone(p.health)}>{t(`health_${p.health}`)}</Badge> },
                { key: "completion", header: t("completion"), numeric: true, cell: (p) => `${n(p.completionPercent, locale)} %` },
                { key: "actual", header: t("actual"), numeric: true, cell: (p) => money(p.actual, locale) },
                { key: "variance", header: t("variance"), numeric: true, cell: (p) => (p.variancePercent === null ? "—" : `${n(p.variancePercent, locale)} %`) },
                { key: "spi", header: "SPI", numeric: true, cell: (p) => n(p.spi, locale) },
                { key: "cpi", header: "CPI", numeric: true, cell: (p) => n(p.cpi, locale) },
                { key: "delayed", header: t("delayedTasks"), numeric: true, cell: (p) => p.delayedTasks },
              ]}
            />
          </>
        )}
      </AsyncContent>
    </Card>
  );
}

function Dashboard({ projectId }: { projectId: string }) {
  const t = useTranslations("insights.executive");
  const locale = useLocale();
  const c = useContainer();
  const w = useWorkspace();
  const query = useApiQuery(["insights", w.orgId, "dashboard", projectId], () => c.insights.projectDashboard(projectId));
  return (
    <AsyncContent query={query} orgId={w.orgId}>
      {(d) => (
        <>
          <div className="ce-grid ce-grid--wide" style={{ marginTop: 16 }}>
            <KpiCard label={t("completion")} value={`${n(d.completionPercent, locale)} %`} />
            <KpiCard label={t("tasksDone")} value={`${d.tasks.done} / ${d.tasks.total}`} hint={t("tasksDetail", { inProgress: d.tasks.inProgress, overdue: d.tasks.overdue })} />
            <KpiCard label={t("openNc")} value={d.openNc} hint={t("openIncidents", { count: d.openIncidents })} />
            <KpiCard label={t("delays")} value={t("daysLost", { count: d.daysLost })} hint={t("delayEvents", { count: d.delayEvents })} />
            {d.health && <KpiCard label={t("health")} value={<Badge tone={statusTone(d.health.status)}>{t.has(`health_${d.health.status}`) ? t(`health_${d.health.status}`) : d.health.status}</Badge>} hint={d.health.score === null ? undefined : t("score", { score: d.health.score })} />}
          </div>
          <ProgressBar value={d.completionPercent} label={t("completion")} />
          <Card title={t("risks")} headingLevel={3} style={{ marginTop: 16 }}>
            {w.can("M14-05") ? <p>{t("riskCount", { count: d.totalRisks })}</p> : <FeatureDenial feature="M14-05" />}
          </Card>
        </>
      )}
    </AsyncContent>
  );
}

function Curve({ projectId }: { projectId: string }) {
  const c = useContainer();
  const w = useWorkspace();
  const query = useApiQuery(["insights", w.orgId, "s-curve", projectId], () => c.insights.sCurve(projectId));
  return (
    <AsyncContent query={query} orgId={w.orgId}>
      {(curve) => <SCurveChart curve={curve} />}
    </AsyncContent>
  );
}
