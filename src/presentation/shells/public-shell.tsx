import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { type ReactNode, Suspense } from "react";
import { type LegalIdentity } from "@/domain/catalog/types";
import { ConsentManager, ConsentSettingsButton } from "@/presentation/analytics/consent-manager";
import { Link } from "@/presentation/i18n/navigation";
import { LanguageSwitcher } from "./language-switcher";

/**
 * Public site frame (website, sign-in pages). The footer always carries the builder credit;
 * the full legal credit comes from the backend legal identity (never retyped here).
 */
export async function PublicShell({ children, legal, signedIn = false, measurementId = null }: { children: ReactNode; legal: LegalIdentity | null; signedIn?: boolean; measurementId?: string | null }) {
  const t = await getTranslations("public");
  const locale = await getLocale();
  const credit = legal ? (locale === "en" ? legal.builtByCreditEn : legal.builtByCreditFr) : null;
  return (
    <>
      <a className="ce-skip-link" href="#main">
        {t("skip")}
      </a>
      <header className="ce-public-header">
        <div className="ce-container ce-public-header__inner">
          <Link href="/" className="ce-brand">
            <Image src="/logo.png" alt="" width={36} height={36} priority />
            <span>ConstructEase Pro</span>
          </Link>
          <nav aria-label={t("mainNav")}>
            <ul className="ce-nav-list">
              <li><Link href="/solutions">{t("nav.solutions")}</Link></li>
              <li><Link href="/pricing">{t("nav.pricing")}</Link></li>
              <li><Link href="/downloads">{t("nav.downloads")}</Link></li>
              <li><Link href="/documentation">{t("nav.documentation")}</Link></li>
              <li><Link href="/help">{t("nav.support")}</Link></li>
            </ul>
          </nav>
          <div className="ce-row">
            <Suspense>
              <LanguageSwitcher />
            </Suspense>
            {signedIn ? (
              <Link className="ce-button ce-button--accent ce-button--small" href="/workspace">
                {t("nav.workspace")}
              </Link>
            ) : (
              <>
                <Link href="/login">{t("nav.login")}</Link>
                <Link className="ce-button ce-button--accent ce-button--small" href="/register">
                  {t("nav.register")}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      {/* The page body stays outside any Suspense boundary so notFound() still answers 404
          (inside a boundary the 200 status is already streamed). The client parts of the
          header, footer and consent banner get their own boundaries instead: React hydrates
          them as separate units and yields between them. */}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="ce-footer">
        <div className="ce-container ce-stack" style={{ gap: 8 }}>
          <p className="ce-footer__credit">Built by ETS MONTHE NETWORK</p>
          {credit && <p>{credit}</p>}
          {legal && (
            <p>
              © {legal.copyrightHolder} · {legal.productName} v{legal.productVersion} ·{" "}
              <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a>
            </p>
          )}
          <nav aria-label={t("footerNav")}>
            <ul className="ce-footer__links">
              <li><Link href="/features">{t("nav.features")}</Link></li>
              <li><Link href="/compare">{t("nav.compare")}</Link></li>
              <li><Link href="/changelog">{t("nav.changelog")}</Link></li>
              <li><Link href="/trust">{t("nav.trust")}</Link></li>
              <li><Link href="/status">{t("nav.status")}</Link></li>
              <li><Link href="/help/contact">{t("nav.contact")}</Link></li>
              <li><Link href="/security">{t("nav.security")}</Link></li>
              <li><Link href="/legal">{t("nav.legal")}</Link></li>
              {measurementId && (
                <li>
                  <Suspense>
                    <ConsentSettingsButton label={t("cookieSettings")} />
                  </Suspense>
                </li>
              )}
            </ul>
          </nav>
        </div>
      </footer>
      <Suspense>
        <ConsentManager measurementId={measurementId} />
      </Suspense>
    </>
  );
}
