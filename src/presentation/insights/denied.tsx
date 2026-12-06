"use client";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** The denial for one feature of a page (plan, desktop-exclusive, permission...), never a dead end. */
export function FeatureDenial({ feature, write = false }: { feature: string; write?: boolean }) {
  const w = useWorkspace();
  const d = w.decision(feature, write);
  if (d.allowed || !d.denial) return null;
  return <DenialNotice reason={d.denial} featureId={feature} isExternalGuest={w.isGuest} canManageBilling={w.isAdmin} orgId={w.orgId} />;
}

export const today = () => new Date().toISOString().slice(0, 10);
