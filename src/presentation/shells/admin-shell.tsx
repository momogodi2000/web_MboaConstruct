"use client";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { displayName } from "@/domain/identity/types";
import { useWorkspace } from "@/presentation/workspace/workspace-context";
import { AppFrame, type NavItem } from "./app-frame";
import { UserMenu } from "./user-menu";

/** Organization administration (web-only, AO). Sections follow WE §6.2. */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations("admin.nav");
  const w = useWorkspace();
  const base = `/admin/${w.orgId}`;
  const items: NavItem[] = [
    { href: base, label: t("overview"), exact: true },
    { href: `${base}/members`, label: t("members") },
    { href: `${base}/invitations`, label: t("invitations") },
    { href: `${base}/roles`, label: t("roles") },
    { href: `${base}/security`, label: t("security") },
    { href: `${base}/devices`, label: t("devices") },
    { href: `${base}/billing`, label: t("billing") },
    { href: `${base}/audit`, label: t("audit") },
    { href: `${base}/profile`, label: t("profile") },
    { href: `${base}/support`, label: t("support") },
  ];
  const user = w.ctx.user;
  return (
    <AppFrame
      areaLabel={t("label")}
      sections={[{ title: w.ctx.activeOrganization?.name, items }, { items: [{ href: `/workspace/${w.orgId}`, label: t("backToWorkspace") }] }]}
      topLeft={<span className="ce-badge ce-badge--info">{t("badge")}</span>}
      topRight={<UserMenu name={displayName(user)} email={user.email} showAdmin={false} orgId={w.orgId} showSuperAdmin={user.isPlatformAdmin} />}
      banner={w.readOnly ? <div className="ce-banner" role="status">{t("readOnly")}</div> : undefined}
    >
      {children}
    </AppFrame>
  );
}
