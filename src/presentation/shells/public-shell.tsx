import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import { type ReactNode, Suspense } from "react";
import { type LegalIdentity } from "@/domain/catalog/types";
import { Link } from "@/presentation/i18n/navigation";
import { LanguageSwitcher } from "./language-switcher";

/**
 * Public site frame (website, sign-in pages). The footer always carries the builder credit;
 * the full legal credit comes from the backend legal identity (never retyped here).
 */
export async function PublicShell({ children, legal, signedIn = false }: { children: ReactNode; legal: LegalIdentity | null; signedIn?: boolean }) {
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
              <li><Link href="/features">{t("nav.features")}</Link></li>
              <li><Link href="/pricing">{t("nav.pricing")}</Link></li>
              <li><Link href="/downloads">{t("nav.downloads")}</Link></li>
              <li><Link href="/legal">{t("nav.legal")}</Link></li>
              <li><Link href="/status">{t("nav.status")}</Link></li>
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
          <p>
            <Link href="/legal">{t("nav.legal")}</Link> · <Link href="/status">{t("nav.status")}</Link>
          </p>
        </div>
      </footer>
    </>
  );
}
