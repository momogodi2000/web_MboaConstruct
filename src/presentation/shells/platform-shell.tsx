"use client";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { type PlatformSection } from "@/domain/platform/capabilities";
import { usePlatform } from "@/presentation/platform/platform-context";
import { AppFrame, type NavItem } from "./app-frame";
import { UserMenu } from "./user-menu";

export const sectionHref = (s: PlatformSection) => (s === "dashboard" ? "/super-admin" : `/super-admin/${s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);

/** Super Admin console (web-only, ConstructEase staff). Navigation follows the sub-role (WE §6.1). */
export function PlatformShell({ children }: { children: ReactNode }) {
  const t = useTranslations("platform.nav");
  const p = usePlatform();
  const items: NavItem[] = p.sections.map((s) => ({ href: sectionHref(s), label: t(s), exact: s === "dashboard" }));
  return (
    <AppFrame
      areaLabel={t("label")}
      supportWidget={false}
      sections={[{ title: t("title"), items }, { items: [{ href: "/account", label: t("account") }] }]}
      topLeft={<span className="ce-badge ce-badge--info">{p.subRole ? t(`roles.${p.subRole}`) : t("roles.none")}</span>}
      topRight={<UserMenu name={p.name} email={p.email} showAdmin={false} showSuperAdmin={false} />}
    >
      {children}
    </AppFrame>
  );
}
