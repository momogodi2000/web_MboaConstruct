"use client";
import { type ReactNode } from "react";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { useWorkspace } from "./workspace-context";

/**
 * Shows children when at least one of the features is readable in the context; otherwise the
 * denial screen for the most relevant reason. Display only: the API still enforces access.
 */
export function FeatureGate({ features, children }: { features: readonly string[]; children: ReactNode }) {
  const w = useWorkspace();
  const decisions = features.map((f) => ({ f, d: w.decision(f) }));
  if (decisions.some((x) => x.d.allowed)) return <>{children}</>;
  const order = ["desktop_exclusive", "unavailable", "suspended", "quota", "plan", "permission"] as const;
  const first = order.map((r) => decisions.find((x) => x.d.denial === r)).find(Boolean) ?? decisions[0];
  return (
    <DenialNotice
      reason={first?.d.denial ?? "permission"}
      featureId={first?.f}
      isExternalGuest={w.isGuest}
      canManageBilling={w.isAdmin}
      orgId={w.orgId}
    />
  );
}

/** Renders children only when the write action is allowed for display purposes. */
export function IfCan({ feature, write = true, children, fallback = null }: { feature: string; write?: boolean; children: ReactNode; fallback?: ReactNode }) {
  const w = useWorkspace();
  return <>{w.can(feature, write) ? children : fallback}</>;
}
