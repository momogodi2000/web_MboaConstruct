"use client";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/presentation/design-system/components";
import { SelectField } from "@/presentation/design-system/form";
import { useWorkspace } from "@/presentation/workspace/workspace-context";

/** The project an operations page works on: `?project=` when valid, else the first project. */
export function useProjectPicker() {
  const t = useTranslations("operations");
  const w = useWorkspace();
  const requested = useSearchParams().get("project");
  const [projectId, setProjectId] = useState(() => w.ctx.projects.find((p) => p.id === requested)?.id ?? w.ctx.projects[0]?.id ?? "");
  const picker =
    w.ctx.projects.length > 0 ? (
      <SelectField
        label={t("project")}
        value={projectId}
        onChange={(e) => setProjectId(e.target.value)}
        options={w.ctx.projects.map((p) => ({ value: p.id, label: p.name }))}
        style={{ maxWidth: 320 }}
      />
    ) : null;
  const empty = <EmptyState title={t("noProject")} />;
  return { projectId, picker, empty };
}
