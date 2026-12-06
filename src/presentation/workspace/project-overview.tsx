"use client";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { Badge, EmptyState, PageHeader } from "@/presentation/design-system/components";
import { humanize, statusTone } from "@/presentation/format";
import { useWorkspace } from "./workspace-context";

/** Project landing page inside the workspace; phase-specific panels are passed as children. */
export function ProjectOverview({ projectId, children }: { projectId: string; children?: ReactNode }) {
  const t = useTranslations("project");
  const w = useWorkspace();
  const p = w.ctx.projects.find((x) => x.id === projectId);
  if (!p) return <EmptyState title={t("notFound")} />;
  return (
    <>
      <PageHeader title={p.name} actions={<Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>} />
      {children}
    </>
  );
}
