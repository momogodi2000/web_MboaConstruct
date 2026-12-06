import { PRIVATE_METADATA } from "@/presentation/seo/metadata";
import { AllClientMessages } from "@/presentation/i18n/client-messages";
import { notFound } from "next/navigation";
import { type ReactNode } from "react";
import { isDomainError } from "@/domain/shared/errors";
import { WorkspaceShell } from "@/presentation/shells/workspace-shell";
import { WorkspaceProvider } from "@/presentation/workspace/workspace-context";
import { loadOrSignIn } from "../../_lib/server";

export const dynamic = "force-dynamic";
export const metadata = PRIVATE_METADATA;

export default async function OrgWorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const ctx = await loadOrSignIn((c) => c.workspace.load({ organizationId: orgId }), `/workspace/${orgId}`).catch((e: unknown) => {
    if (isDomainError(e) && (e.status === 403 || e.status === 404)) notFound();
    throw e;
  });
  if (ctx.activeOrganization?.id !== orgId) notFound();
  return (
    <AllClientMessages>
      <WorkspaceProvider orgId={orgId} initial={ctx}>
        <WorkspaceShell>{children}</WorkspaceShell>
      </WorkspaceProvider>
    </AllClientMessages>
  );
}
