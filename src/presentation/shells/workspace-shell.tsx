"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import { displayName } from "@/domain/identity/types";
import { moduleNavigation } from "@/domain/workspace/modules";
import { useContainer } from "@/presentation/hooks/use-container";
import { useRouter } from "@/presentation/i18n/navigation";
import { WorkspaceSearchBox } from "@/presentation/work/search";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { AppFrame, type NavItem } from "./app-frame";
import { NotificationBell } from "./notification-bell";
import { UserMenu } from "./user-menu";

function OrganizationSwitcher() {
  const t = useTranslations("shell");
  const w = useWorkspace();
  const c = useContainer();
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  if (w.ctx.memberships.length < 2) return <span className="ce-data">{w.ctx.activeOrganization?.name}</span>;
  return (
    <div className="ce-row" style={{ gap: 6 }}>
      <label htmlFor={id} className="ce-small">{t("organization")}</label>
      <select
        id={id}
        className="ce-select"
        style={{ width: "auto", minHeight: 32 }}
        value={w.orgId}
        onChange={async (e) => {
          const next = e.target.value;
          setError(null);
          try {
            await c.workspace.switchOrganization(w.ctx, next);
            router.push(`/workspace/${next}`);
          } catch {
            setError(t("switchFailed"));
          }
        }}
      >
        {w.ctx.memberships.map((m) => (
          <option key={m.organizationId} value={m.organizationId}>
            {m.organizationName} ({m.roleCode})
          </option>
        ))}
      </select>
      {error && <span role="alert" className="ce-field__error">{error}</span>}
    </div>
  );
}

function ProjectSelector() {
  const t = useTranslations("shell");
  const w = useWorkspace();
  const router = useRouter();
  const id = useId();
  if (w.ctx.projects.length === 0) return null;
  return (
    <div className="ce-row" style={{ gap: 6 }}>
      <label htmlFor={id} className="ce-small">{t("project")}</label>
      <select
        id={id}
        className="ce-select"
        style={{ width: "auto", minHeight: 32, maxWidth: 260 }}
        defaultValue=""
        onChange={(e) => e.target.value && router.push(`/workspace/${w.orgId}/projects/${e.target.value}`)}
      >
        <option value="">{t("chooseProject")}</option>
        {w.ctx.projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Collaboration pages shared by internal roles and external guests (Phase D). */
const PORTAL_PAGES = [
  { slug: "documents", features: ["M5-01"] },
  { slug: "discussions", features: ["M7-02"] },
  { slug: "approvals", features: ["M5-07", "M6-03", "M6-02"] },
  { slug: "invoices", features: ["M6-01", "M6-02", "M6-03"] },
  { slug: "payments", features: ["M6-09"] },
  { slug: "defects", features: ["M13-02"] },
  { slug: "supplier", features: ["M11-02"] },
] as const;

/** Internal operational pages for the project team (Phase E). */
const OPERATIONS_PAGES = [
  { slug: "tasks", features: ["M3-03"] },
  { slug: "site", features: ["M4-01", "M4-17"] },
  { slug: "quality", features: ["M4-13"] },
  { slug: "finance", features: ["M6-10", "M6-12"] },
  { slug: "circuits", features: ["M5-05", "M5-06"] },
  { slug: "equipment", features: ["M3-14"] },
  { slug: "contracts", features: ["M3-18"] },
] as const;

/** Shared services across modules (Wave 3): inbox, calendar, search. `null` = every member. */
const WORK_PAGES = [
  { slug: "approvals", features: ["M5-05", "M6-01", "M6-02", "M6-03"] },
  { slug: "calendar", features: ["M3-03"] },
  { slug: "search", features: null },
  { slug: "imports", features: ["P0-07"] },
  { slug: "reports", features: ["M14-07", "M14-06"] },
  { slug: "support", features: null },
] as const;

const INSIGHTS_PAGES = [
  { slug: "executive", features: ["M14-01", "M14-03"] },
  { slug: "ai", features: ["M9-01", "M9-03"] },
  { slug: "bim", features: ["M10-01"] },
  { slug: "hr", features: ["M12-05", "M12-06"] },
  { slug: "compliance", features: ["M13-02", "M13-06"] },
] as const;

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const t = useTranslations("shell");
  const tm = useTranslations("modules");
  const td = useTranslations("denial");
  const w = useWorkspace();
  const base = `/workspace/${w.orgId}`;
  const modules = moduleNavigation(w.ctx).filter((m) => m.state !== "hidden");
  const items: NavItem[] = [
    { href: base, label: t("dashboard"), exact: true },
    ...modules.map((m) => ({
      href: `${base}/${m.slug}`,
      label: tm(m.code),
      locked: m.state === "locked",
      lockLabel: m.denial ? td(`${m.denial}.short`) : undefined,
    })),
    { href: `${base}/notifications`, label: t("notifications") },
  ];
  const tp = useTranslations("portal.nav");
  const portal: NavItem[] = PORTAL_PAGES.filter((pg) => pg.features.some((f) => w.can(f))).map((pg) => ({ href: `${base}/portal/${pg.slug}`, label: tp(pg.slug) }));
  const to = useTranslations("operations.nav");
  const operations: NavItem[] = OPERATIONS_PAGES.filter((pg) => pg.features.some((f) => w.can(f))).map((pg) => ({ href: `${base}/operations/${pg.slug}`, label: to(pg.slug) }));
  const ti = useTranslations("insights.nav");
  const insights: NavItem[] = INSIGHTS_PAGES.filter((pg) => pg.features.some((f) => w.can(f))).map((pg) => ({ href: `${base}/insights/${pg.slug}`, label: ti(pg.slug) }));
  const tw = useTranslations("work.nav");
  const work: NavItem[] = WORK_PAGES.filter((pg) => !pg.features || pg.features.some((f) => w.can(f) || w.decision(f).denial === "desktop_exclusive")).map((pg) => ({ href: `${base}/${pg.slug}`, label: tw(pg.slug) }));
  const sections = [
    { title: w.ctx.activeOrganization?.name, items },
    { title: tw("title"), items: work },
    ...(operations.length ? [{ title: to("title"), items: operations }] : []),
    ...(insights.length ? [{ title: ti("title"), items: insights }] : []),
    ...(portal.length ? [{ title: tp("title"), items: portal }] : []),
    { items: [{ href: "/account/support", label: t("support") }] },
  ];
  const user = w.ctx.user;
  return (
    <AppFrame
      areaLabel={t("workspaceNav")}
      sections={sections}
      topLeft={
        <>
          <OrganizationSwitcher />
          <ProjectSelector />
          {w.role && <span className="ce-badge ce-badge--info">{t(`roles.${w.role}`)}</span>}
        </>
      }
      topRight={
        <>
          <WorkspaceSearchBox />
          <NotificationBell href={`${base}/notifications`} />
          <UserMenu name={displayName(user)} email={user.email} showAdmin={w.isAdmin} orgId={w.orgId} showSuperAdmin={user.isPlatformAdmin} />
        </>
      }
      banner={w.readOnly ? <div className="ce-banner" role="status">{t("readOnlyBanner")}</div> : undefined}
    >
      {children}
    </AppFrame>
  );
}
