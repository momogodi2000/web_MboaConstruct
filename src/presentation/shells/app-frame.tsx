"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, Suspense, useState } from "react";
import { MenuIcon } from "@/presentation/design-system/icons";
import { Link, usePathname } from "@/presentation/i18n/navigation";
import { SupportWidget } from "@/presentation/support/support-widget";
import { LanguageSwitcher } from "./language-switcher";

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly locked?: boolean;
  readonly lockLabel?: string;
  readonly exact?: boolean;
}

export interface NavSection {
  readonly title?: string;
  readonly items: readonly NavItem[];
}

/** Shared frame of the account area, workspace, Admin and Super Admin: sidebar + top bar. */
export function AppFrame({
  areaLabel,
  sections,
  topLeft,
  topRight,
  banner,
  supportWidget = true,
  children,
}: {
  areaLabel: string;
  /** Customer help widget; off in the Super Admin console (staff are the support). */
  supportWidget?: boolean;
  sections: readonly NavSection[];
  topLeft?: ReactNode;
  topRight?: ReactNode;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const isCurrent = (item: NavItem) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));
  return (
    <>
      <a className="ce-skip-link" href="#main">
        {t("skip")}
      </a>
      <div className={collapsed ? "ce-shell ce-shell--collapsed" : "ce-shell"}>
        <aside className="ce-sidebar" aria-label={areaLabel}>
          <div className="ce-row ce-row--between">
            <Link href="/" className="ce-brand" style={{ color: "#fff" }}>
              <span className="ce-sidebar__label">ConstructEase Pro</span>
            </Link>
            <button type="button" className="ce-sidebar__toggle" aria-expanded={!collapsed} aria-label={collapsed ? t("expand") : t("collapse")} onClick={() => setCollapsed((v) => !v)}>
              <MenuIcon />
            </button>
          </div>
          <nav aria-label={areaLabel}>
            {sections.map((s, i) => (
              <div key={i}>
                {s.title && <div className="ce-sidebar__section ce-sidebar__label">{s.title}</div>}
                <ul className="ce-sidebar__nav">
                  {s.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={item.locked ? "ce-sidebar__link ce-sidebar__link--locked" : "ce-sidebar__link"}
                        aria-current={isCurrent(item) ? "page" : undefined}
                        title={item.label}
                      >
                        <span aria-hidden="true">{item.label.charAt(0)}</span>
                        <span className="ce-sidebar__label">
                          {item.label}
                          {item.locked && item.lockLabel && <span className="ce-sr-only"> ({item.lockLabel})</span>}
                          {item.locked && <span aria-hidden="true"> · {item.lockLabel}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
        <div style={{ minWidth: 0 }}>
          <header className="ce-topbar">
            <div className="ce-row">{topLeft}</div>
            <div className="ce-row">
              <Suspense>
                <LanguageSwitcher tone="dark" />
              </Suspense>
              {topRight}
            </div>
          </header>
          {banner}
          <main id="main" tabIndex={-1} className="ce-main">
            {children}
          </main>
          <footer className="ce-muted ce-small" style={{ padding: "16px 24px" }}>
            Built by ETS MONTHE NETWORK
          </footer>
        </div>
      </div>
      {supportWidget && <SupportWidget />}
    </>
  );
}
