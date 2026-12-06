"use client";
import { useTranslations } from "next-intl";
import { publicConfig } from "@/di/config";
import { desktopDeepLink, type DesktopTarget } from "@/domain/desktop/deep-link";

/**
 * "Open in the desktop application" (Wave 5). The link holds identifiers only; the desktop
 * application signs in with its own licence session and checks access again. Hidden when no
 * scheme is configured or an identifier does not validate.
 */
export function OpenInDesktop({ target, scheme = publicConfig.desktopUrlScheme, label }: { target: DesktopTarget; scheme?: string | null; label?: string }) {
  const t = useTranslations("desktopLink");
  const href = desktopDeepLink(scheme, target);
  if (!href) return null;
  return (
    <span className="ce-stack" style={{ gap: 4 }}>
      <a className="ce-button ce-button--secondary" href={href} rel="nofollow noopener">
        {label ?? t("open")}
      </a>
      <span className="ce-small ce-muted">{t("hint")}</span>
    </span>
  );
}
