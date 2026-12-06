"use client";
import { type ReactNode } from "react";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** Organization administration is reserved to AO (display only; the API enforces it too). */
export function AdminGate({ children }: { children: ReactNode }) {
  const w = useWorkspace();
  if (!w.isAdmin) return <DenialNotice reason="permission" orgId={w.orgId} isExternalGuest={w.isGuest} />;
  return <>{children}</>;
}
