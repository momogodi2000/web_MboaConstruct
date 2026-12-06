"use client";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { type DenialReason } from "@/domain/shared/denial";
import { showsUpgrade } from "@/domain/shared/denial";
import { Link } from "@/presentation/i18n/navigation";
import { ClockIcon, DesktopIcon, GaugeIcon, LockIcon, PauseIcon } from "@/presentation/design-system/icons";
import { publicConfig } from "@/di/config";

const ICONS: Record<DenialReason, typeof LockIcon> = {
  permission: LockIcon,
  plan: LockIcon,
  quota: GaugeIcon,
  desktop_exclusive: DesktopIcon,
  suspended: PauseIcon,
  unavailable: ClockIcon,
};

/**
 * One screen per denial reason (WE §14). Desktop-exclusive is an explanation with the download
 * link, never a paywall; only a plan denial may point to the subscription, and never for
 * external guests (v5 §10.3).
 */
export function DenialNotice({
  reason,
  featureId,
  isExternalGuest = false,
  canManageBilling = false,
  orgId,
  desktopDownloadUrl,
}: {
  reason: DenialReason;
  featureId?: string;
  isExternalGuest?: boolean;
  canManageBilling?: boolean;
  orgId?: string;
  desktopDownloadUrl?: string | null;
}) {
  const t = useTranslations("denial");
  const Icon = ICONS[reason];
  const download = desktopDownloadUrl || publicConfig.desktopDownloadUrl;
  const scheme = publicConfig.desktopUrlScheme;
  const headingId = `denial-${reason}-${useId().replace(/:/g, "")}`;
  return (
    <section className="ce-card" aria-labelledby={headingId} data-denial={reason} style={{ maxWidth: 720 }}>
      <div className="ce-row" style={{ alignItems: "flex-start", flexWrap: "nowrap", gap: 16 }}>
        <Icon width={32} height={32} style={{ flexShrink: 0, color: "var(--ce-primary)" }} />
        <div>
          <h2 id={headingId}>{t(`${reason}.title`)}</h2>
          <p>{isExternalGuest && reason === "plan" ? t("plan.guest") : t(`${reason}.body`)}</p>
          {featureId && (
            <p className="ce-muted ce-small">
              {t("feature")} <code>{featureId}</code>
            </p>
          )}
          {reason === "desktop_exclusive" && (
            <>
              <p>{t("desktop_exclusive.why")}</p>
              <p>{t("desktop_exclusive.os")}</p>
              <p className="ce-muted">{t("desktop_exclusive.owned")}</p>
              <div className="ce-row">
                {download ? (
                  <a className="ce-button" href={download}>
                    {t("desktop_exclusive.download")}
                  </a>
                ) : (
                  <Link className="ce-button" href="/downloads">
                    {t("desktop_exclusive.download")}
                  </Link>
                )}
                {scheme && featureId && (
                  <a className="ce-button ce-button--secondary" href={`${scheme}://open?feature=${encodeURIComponent(featureId)}${orgId ? `&organization=${encodeURIComponent(orgId)}` : ""}`}>
                    {t("desktop_exclusive.open")}
                  </a>
                )}
              </div>
            </>
          )}
          {reason === "permission" && <p className="ce-muted">{t("permission.action")}</p>}
          {showsUpgrade(reason, isExternalGuest) && canManageBilling && orgId && (
            <Link className="ce-button ce-button--accent" href={`/admin/${orgId}/billing`}>
              {t("plan.action")}
            </Link>
          )}
          {reason === "plan" && !isExternalGuest && !canManageBilling && <p className="ce-muted">{t("plan.askOwner")}</p>}
          {reason === "suspended" && canManageBilling && orgId && (
            <Link className="ce-button" href={`/admin/${orgId}/billing`}>
              {t("suspended.action")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
