"use client";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { AppFrame } from "@/presentation/shells/app-frame";
import { UserMenu } from "@/presentation/shells/user-menu";

export function AccountShell({ name, email, isPlatformAdmin, children }: { name: string; email: string; isPlatformAdmin: boolean; children: ReactNode }) {
  const t = useTranslations("account.nav");
  const ts = useTranslations("shell");
  const items = [
    { href: "/account", label: t("overview"), exact: true },
    { href: "/account/profile", label: t("profile") },
    { href: "/account/security", label: t("security") },
    { href: "/account/invitations", label: t("invitations") },
    { href: "/account/notifications", label: t("notifications") },
    { href: "/account/privacy", label: t("privacy") },
    { href: "/account/payments", label: t("payments") },
    { href: "/account/support", label: t("support") },
  ];
  return (
    <AppFrame
      areaLabel={t("label")}
      sections={[{ items }, { title: ts("workspaces"), items: [{ href: "/workspace", label: ts("openWorkspace") }] }]}
      topRight={<UserMenu name={name} email={email} showAdmin={false} showSuperAdmin={isPlatformAdmin} />}
    >
      {children}
    </AppFrame>
  );
}
