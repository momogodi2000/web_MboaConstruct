import { type WorkspaceRepository } from "@/domain/workspace/ports";
import { type WorkspaceContext } from "@/domain/workspace/types";
import { DomainError } from "@/domain/shared/errors";

export function workspaceUseCases(repo: WorkspaceRepository) {
  return {
    load: (params: { organizationId?: string; projectId?: string } = {}): Promise<WorkspaceContext> => repo.getContext(params),
    /**
     * Switches organization. The membership is checked against the loaded context first so the
     * user gets an immediate answer, but the backend validates the switch again (W5).
     */
    async switchOrganization(ctx: WorkspaceContext, organizationId: string): Promise<void> {
      if (!ctx.memberships.some((m) => m.organizationId === organizationId)) {
        throw new DomainError({ kind: "denied", status: 403, code: "NOT_ORG_MEMBER", message: "Not a member of this organization.", denial: "permission" });
      }
      await repo.switchOrganization(organizationId);
    },
  };
}

export type WorkspaceUseCases = ReturnType<typeof workspaceUseCases>;
