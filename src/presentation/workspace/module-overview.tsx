"use client";
import { useLocale, useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { type FeatureInfo } from "@/domain/catalog/types";
import { denialFromCode } from "@/domain/shared/denial";
import { featureDecision } from "@/domain/workspace/access";
import { moduleNavigation, type ModuleCode } from "@/domain/workspace/modules";
import { type FeatureAccess } from "@/domain/workspace/types";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { Badge, PageHeader } from "@/presentation/design-system/components";
import { DataTable } from "@/presentation/design-system/table";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { Link } from "@/presentation/i18n/navigation";
import { useWorkspace } from "./workspace-context";

/**
 * Feature availability of one module for the current user (P0-11, W2): every feature with its
 * web status. Desktop-exclusive features say "desktop required" and link to the explanation.
 */
export function ModuleOverview({ code, children }: { code: ModuleCode; children?: ReactNode }) {
  const t = useTranslations("moduleOverview");
  const tm = useTranslations("modules");
  const td = useTranslations("denial");
  const locale = useLocale();
  const w = useWorkspace();
  const c = useContainer();
  const catalog = useApiQuery(["feature-catalog"], () => c.catalog.features(), { staleTime: 3_600_000 });
  const entry = moduleNavigation(w.ctx).find((m) => m.code === code);
  const features = Object.values(w.ctx.features)
    .filter((f) => f.module === code)
    .sort((a, b) => a.featureId.localeCompare(b.featureId, undefined, { numeric: true }));
  const info = new Map<string, FeatureInfo>((catalog.data ?? []).map((f) => [f.featureId, f]));
  const name = (f: FeatureAccess) => {
    const i = info.get(f.featureId);
    return i ? (locale === "en" ? i.nameEn : i.nameFr) : f.featureId;
  };
  if (!entry || entry.state !== "open") {
    return (
      <>
        <PageHeader title={tm(code)} />
        <DenialNotice reason={entry?.denial ?? "permission"} isExternalGuest={w.isGuest} canManageBilling={w.isAdmin} orgId={w.orgId} />
      </>
    );
  }
  const status = (f: FeatureAccess) => {
    if (f.allowed) {
      const write = featureDecision(w.ctx, f.featureId, true);
      return write.allowed ? <Badge tone="success">{t("available")}</Badge> : <Badge tone="info">{t("readOnly")}</Badge>;
    }
    const reason = denialFromCode(f.reasonCode) ?? "permission";
    if (reason === "desktop_exclusive") {
      return (
        <Link href={`/workspace/${w.orgId}/desktop-required?feature=${encodeURIComponent(f.featureId)}`}>
          <Badge tone="info">{td("desktop_exclusive.short")}</Badge>
        </Link>
      );
    }
    return <Badge tone="warning">{td(`${reason}.short`)}</Badge>;
  };
  return (
    <>
      <PageHeader title={tm(code)} description={t("intro")} />
      {children}
      <DataTable
        caption={t("caption", { module: tm(code) })}
        rows={features}
        rowKey={(f) => f.featureId}
        empty={t("none")}
        columns={[
          { key: "id", header: t("feature"), cell: (f) => <><span className="ce-data">{f.featureId}</span> {name(f)}</> },
          { key: "status", header: t("status"), cell: status },
        ]}
      />
    </>
  );
}
