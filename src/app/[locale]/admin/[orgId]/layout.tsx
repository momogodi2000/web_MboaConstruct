import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { AllClientMessages } from "@/presentation/i18n/client-messages";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";
import { isDomainError } from "@/domain/shared/errors";
import { AdminGate } from "@/presentation/admin/admin-gate";
import { AdminShell } from "@/presentation/shells/admin-shell";
import { WorkspaceProvider } from "@/presentation/workspace/workspace-context";
import { loadOrSignIn } from "../../_lib/server";

export const dynamic = "force-dynamic";
export const metadata = PRIVATE_METADATA;

/** Organization administration (web-only, AO): WE §6.2, Phase C. */
export default async function AdminLayout({ children, params }: { children: ReactNode; params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const ctx = await loadOrSignIn((c) => c.workspace.load({ organizationId: orgId }), `/admin/${orgId}`).catch((e: unknown) => {
    if (isDomainError(e) && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  });
  if (ctx.activeOrganization?.id !== orgId) notFound();
  return (
    <AllClientMessages>
      <WorkspaceProvider orgId={orgId} initial={ctx}>
        <AdminShell>
          <AdminGate>{children}</AdminGate>
        </AdminShell>
      </WorkspaceProvider>
    </AllClientMessages>
  );
}
