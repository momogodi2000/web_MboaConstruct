import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { AllClientMessages } from "@/presentation/i18n/client-messages";
import { getTranslations } from "next-intl/server";
import { getLocale } from "next-intl/server";
import { displayName } from "@/domain/identity/types";
import { AccountShell } from "@/presentation/account/account-shell";
import { EmptyState, PageHeader } from "@/presentation/design-system/components";
import { Link, redirect } from "@/presentation/i18n/navigation";
import { loadOrSignIn } from "../_lib/server";

export const dynamic = "force-dynamic";
export const metadata = PRIVATE_METADATA;

/** Entry point: opens the active organization's workspace (or the first membership). */
export default async function WorkspaceIndex() {
  const ctx = await loadOrSignIn((c) => c.workspace.load(), "/workspace");
  const locale = await getLocale();
  const target = ctx.activeOrganization?.id ?? ctx.memberships[0]?.organizationId;
  if (target) redirect({ href: `/workspace/${target}`, locale });
  const t = await getTranslations("workspaceIndex");
  return (
    <AllClientMessages>
      <AccountShell name={displayName(ctx.user)} email={ctx.user.email} isPlatformAdmin={ctx.user.isPlatformAdmin}>
        <PageHeader title={t("noOrganization")} />
        <EmptyState title={t("body")}>
          <Link href="/account/invitations">{t("invitations")}</Link>
        </EmptyState>
      </AccountShell>
    </AllClientMessages>
  );
}
