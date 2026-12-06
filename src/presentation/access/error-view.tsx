"use client";
import { useTranslations } from "next-intl";
import { type DomainError } from "@/domain/shared/errors";
import { Alert, Button } from "@/presentation/design-system/components";
import { DenialNotice } from "./denial-notice";

/** Renders any DomainError: denials get their own screen, the rest a plain alert. */
export function ErrorView({
  error,
  onRetry,
  isExternalGuest,
  canManageBilling,
  orgId,
}: {
  error: DomainError;
  onRetry?: () => void;
  isExternalGuest?: boolean;
  canManageBilling?: boolean;
  orgId?: string;
}) {
  const t = useTranslations("errors");
  if (error.denial) {
    return <DenialNotice reason={error.denial} isExternalGuest={isExternalGuest} canManageBilling={canManageBilling} orgId={orgId} desktopDownloadUrl={error.desktopDownloadUrl} />;
  }
  const key = (["unauthenticated", "not_found", "network", "rate_limited", "conflict", "precondition_required"] as const).find((k) => k === error.kind) ?? "generic";
  return (
    <Alert tone="danger" title={t(`${key}.title`)} role="alert">
      <p>{key === "generic" ? error.message || t("generic.body") : t(`${key}.body`)}</p>
      {onRetry && (
        <Button variant="secondary" size="small" onClick={onRetry}>
          {t("retry")}
        </Button>
      )}
    </Alert>
  );
}

/** Version conflict (409): show both versions' existence and let the user reload; never overwrite. */
export function ConflictNotice({ error, onReload }: { error: DomainError; onReload: () => void }) {
  const tc = useTranslations("errors.conflict");
  return (
    <Alert tone="warning" title={tc("title")} role="alert">
      <p>{tc("body")}</p>
      {error.currentVersion !== null && <p className="ce-small">{tc("version", { version: error.currentVersion })}</p>}
      <Button variant="secondary" size="small" onClick={onReload}>
        {tc("reload")}
      </Button>
    </Alert>
  );
}
