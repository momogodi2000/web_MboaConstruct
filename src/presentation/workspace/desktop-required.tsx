"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { DenialNotice } from "@/presentation/access/denial-notice";
import { PageHeader } from "@/presentation/design-system/components";
import { useApiQuery } from "@/presentation/hooks/use-api";
import { useContainer } from "@/presentation/hooks/use-container";
import { useWorkspace } from "./workspace-context";

/** "Open in the desktop app" explanation for a desktop-exclusive feature (WE §14). Never a paywall. */
export function DesktopRequired() {
  const t = useTranslations("desktopRequired");
  const locale = useLocale();
  const w = useWorkspace();
  const c = useContainer();
  const feature = useSearchParams().get("feature") ?? undefined;
  const catalog = useApiQuery(["feature-catalog"], () => c.catalog.features(), { staleTime: 3_600_000 });
  const info = feature ? catalog.data?.find((f) => f.featureId === feature) : undefined;
  return (
    <>
      <PageHeader title={t("title")} description={info ? (locale === "en" ? info.nameEn : info.nameFr) : undefined} />
      {info && <p className="ce-muted">{locale === "en" ? info.benefitEn : info.benefitFr}</p>}
      <DenialNotice reason="desktop_exclusive" featureId={feature} orgId={w.orgId} isExternalGuest={w.isGuest} />
    </>
  );
}
