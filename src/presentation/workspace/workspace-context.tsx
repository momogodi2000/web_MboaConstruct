"use client";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { activeRole, canOpenAdmin, featureDecision, isExternalGuest, isReadOnly } from "@/domain/workspace/access";
import { type WorkspaceContext } from "@/domain/workspace/types";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";

interface WorkspaceValue {
  readonly ctx: WorkspaceContext;
  readonly orgId: string;
  readonly role: string | null;
  readonly isGuest: boolean;
  readonly isAdmin: boolean;
  readonly readOnly: boolean;
  /** Display-only helpers; the API still decides every action. */
  can(featureId: string, write?: boolean): boolean;
  decision(featureId: string, write?: boolean): ReturnType<typeof featureDecision>;
}

const Ctx = createContext<WorkspaceValue | null>(null);

export const workspaceKey = (orgId: string) => ["workspace", orgId] as const;

export function WorkspaceProvider({ orgId, initial, children }: { orgId: string; initial: WorkspaceContext; children: ReactNode }) {
  const c = useContainer();
  const q = useApiQuery(workspaceKey(orgId), () => c.workspace.load({ organizationId: orgId }), { initialData: initial, staleTime: 30_000 });
  const ctx = q.data ?? initial;
  const value = useMemo<WorkspaceValue>(() => {
    const role = activeRole(ctx);
    return {
      ctx,
      orgId,
      role,
      isGuest: isExternalGuest(role),
      isAdmin: canOpenAdmin(ctx),
      readOnly: isReadOnly(ctx),
      can: (featureId, write = false) => featureDecision(ctx, featureId, write).allowed,
      decision: (featureId, write = false) => featureDecision(ctx, featureId, write),
    };
  }, [ctx, orgId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return v;
}

export function useOptionalWorkspace(): WorkspaceValue | null {
  return useContext(Ctx);
}
