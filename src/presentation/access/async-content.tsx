"use client";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { type DomainError } from "@/domain/shared/errors";
import { Skeleton } from "@/presentation/design-system/components";
import { ErrorView } from "./error-view";

/** Loading skeleton, error or denial screen, then the content. */
export function AsyncContent<T>({
  query,
  children,
  orgId,
  isExternalGuest,
  canManageBilling,
}: {
  query: { data: T | undefined; error: DomainError | null; isPending: boolean; refetch: () => unknown };
  children: (data: T) => ReactNode;
  orgId?: string;
  isExternalGuest?: boolean;
  canManageBilling?: boolean;
}) {
  const t = useTranslations("common");
  if (query.isPending) return <Skeleton label={t("loading")} />;
  if (query.error) return <ErrorView error={query.error} onRetry={() => query.refetch()} orgId={orgId} isExternalGuest={isExternalGuest} canManageBilling={canManageBilling} />;
  if (query.data === undefined) return null;
  return <>{children(query.data)}</>;
}
