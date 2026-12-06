"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import { displayName } from "@/domain/identity/types";
import { moduleNavigation } from "@/domain/workspace/modules";
import { useContainer } from "@/presentation/hooks/use-container";
import { useRouter } from "@/presentation/i18n/navigation";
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
  const user = w.ctx.user;
  return (
    <AppFrame
      areaLabel={t("workspaceNav")}
      sections={portal.length ? [{ title: w.ctx.activeOrganization?.name, items }, { title: tp("title"), items: portal }] : [{ title: w.ctx.activeOrganization?.name, items }]}
      topLeft={
        <>
          <OrganizationSwitcher />
          <ProjectSelector />
          {w.role && <span className="ce-badge ce-badge--info">{t(`roles.${w.role}`)}</span>}
        </>
      }
      topRight={
        <>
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
