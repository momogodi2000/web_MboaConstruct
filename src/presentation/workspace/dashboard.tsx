"use client";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { dashboardKind } from "@/domain/workspace/dashboards";
import { moduleNavigation } from "@/domain/workspace/modules";
import { shortcutHref, visibleShortcuts } from "@/domain/workspace/role-shortcuts";
import { Badge, Card, KpiCard, PageHeader } from "@/presentation/design-system/components";
import { formatDate, humanize, statusTone } from "@/presentation/format";
import { Link } from "@/presentation/i18n/navigation";
import { useWorkspace } from "./workspace-context";

/**
 * Role dashboard (WE §13). Each role gets its own heading, focus text and the modules it can use;
 * richer role widgets are registered per phase through `slots`.
 */
export function RoleDashboard({ slots }: { slots?: Partial<Record<string, ReactNode>> }) {
  const t = useTranslations("dashboard");
  const tm = useTranslations("modules");
  const tr = useTranslations("shell.roles");
  const td = useTranslations("denial");
  const locale = useLocale();
  const w = useWorkspace();
  const kind = dashboardKind(w.role) ?? "project_manager";
  const modules = moduleNavigation(w.ctx);
  const open = modules.filter((m) => m.state === "open");
  const locked = modules.filter((m) => m.state === "locked");
  const sub = w.ctx.subscription;
  const shortcuts = visibleShortcuts(kind, (f) => w.can(f), w.isAdmin);
  return (
    <>
      <PageHeader title={t(`kinds.${kind}.title`)} description={t(`kinds.${kind}.focus`)} />
      <div className="ce-grid" style={{ marginBottom: 24 }}>
        <KpiCard label={t("role")} value={w.role ? tr(w.role) : "—"} />
        {!w.isGuest && <KpiCard label={t("projects")} value={w.ctx.projects.length} />}
        <KpiCard label={t("modulesOpen")} value={open.length} />
        {sub && !w.isGuest && (
          <KpiCard
            label={t("plan")}
            value={sub.planName || sub.planCode}
            hint={
              <>
                <Badge tone={statusTone(sub.status)}>{humanize(sub.status)}</Badge>
                {sub.currentPeriodEnd && <span className="ce-small"> {t("until", { date: formatDate(sub.currentPeriodEnd, locale) })}</span>}
              </>
            }
          />
        )}
      </div>
      {shortcuts.length > 0 && (
        <nav aria-label={t("shortcuts.title")} className="ce-card" style={{ marginBottom: 24 }}>
          <h2>{t("shortcuts.title")}</h2>
          <ul className="ce-row" style={{ listStyle: "none", padding: 0, margin: 0, gap: 8, flexWrap: "wrap" }}>
            {shortcuts.map((s) => (
              <li key={s.key}>
                <Link className="ce-button ce-button--secondary ce-button--small" href={shortcutHref(s, w.orgId)}>
                  {t(`shortcuts.${s.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {slots?.[kind]}
      <div className="ce-grid ce-grid--wide">
        <Card title={t("myModules")}>
          {open.length === 0 ? (
            <p className="ce-muted">{t("noModules")}</p>
          ) : (
            <ul className="ce-list">
              {open.map((m) => (
                <li key={m.code}>
                  <Link href={`/workspace/${w.orgId}/${m.slug}`}>{tm(m.code)}</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {!w.isGuest && w.ctx.projects.length > 0 && (
          <Card title={t("recentProjects")}>
            <ul className="ce-list">
              {w.ctx.projects.slice(0, 8).map((p) => (
                <li key={p.id} className="ce-row ce-row--between">
                  <Link href={`/workspace/${w.orgId}/projects/${p.id}`}>{p.name}</Link>
                  <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {locked.length > 0 && (
          <Card title={t("lockedModules")}>
            <ul className="ce-list">
              {locked.map((m) => (
                <li key={m.code} className="ce-row ce-row--between">
                  <Link href={`/workspace/${w.orgId}/${m.slug}`}>{tm(m.code)}</Link>
                  {m.denial && <Badge tone={m.denial === "desktop_exclusive" ? "info" : "warning"}>{td(`${m.denial}.short`)}</Badge>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
