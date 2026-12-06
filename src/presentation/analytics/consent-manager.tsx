"use client";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { type ConsentChoice, consentModeState, CONSENT_STORAGE_KEY, isTrackablePath, makeConsent, parseConsent } from "@/domain/site/consent";
import { Link } from "@/presentation/i18n/navigation";

export const OPEN_CONSENT_EVENT = "ce:consent:open";

type Gtag = (...args: unknown[]) => void;
type W = Window & { dataLayer?: unknown[]; gtag?: Gtag } & Record<string, unknown>;

function readStored(): ConsentChoice | null {
  try {
    return parseConsent(window.localStorage.getItem(CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

function store(choice: ConsentChoice) {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(choice));
  } catch {
    /* private mode: the choice lasts for this page only */
  }
}

/** Removes the GA cookies of this site (after a withdrawal). */
function clearGaCookies() {
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0]?.trim();
    if (name && (name === "_ga" || name.startsWith("_ga_"))) {
      document.cookie = `${name}=; Max-Age=0; Path=/`;
      document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${location.hostname}`;
    }
  }
}

/**
 * Loads gtag.js only after an explicit "accept" (Consent Mode v2: everything denied by default,
 * ads never granted, automatic page views off). The script is created by this nonce-trusted
 * bundle, so the CSP's 'strict-dynamic' admits it; the GA hosts are in the CSP only on public
 * pages and only when an ID is configured.
 */
export function loadGtag(id: string, choice: ConsentChoice) {
  const w = window as unknown as W;
  w[`ga-disable-${id}`] = false;
  if (w.gtag) {
    w.gtag("consent", "update", consentModeState(choice));
    return;
  }
  w.dataLayer = w.dataLayer ?? [];
  const gtag: Gtag = function gtag() {
    // gtag.js expects the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag = gtag;
  gtag("consent", "default", consentModeState(null));
  gtag("consent", "update", consentModeState(choice));
  gtag("js", new Date());
  gtag("config", id, { send_page_view: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

export function ConsentManager({ measurementId }: { measurementId: string | null }) {
  const t = useTranslations("consent");
  const pathname = usePathname();
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [open, setOpen] = useState(false);
  const [customize, setCustomize] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (!measurementId) return;
    const stored = readStored();
    // Reading localStorage happens after hydration so server and client markup agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoice(stored);
    setOpen(stored === null);
    const reopen = () => {
      setAnalytics(readStored()?.analytics ?? false);
      setCustomize(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, [measurementId]);

  // Page views of public pages only; leaving the public site switches GA off entirely.
  useEffect(() => {
    if (!measurementId || !choice?.analytics) return;
    const w = window as unknown as W;
    if (!isTrackablePath(pathname)) {
      w[`ga-disable-${measurementId}`] = true;
      return;
    }
    if (!loaded.current) {
      loadGtag(measurementId, choice);
      loaded.current = true;
    }
    w[`ga-disable-${measurementId}`] = false;
    w.gtag?.("event", "page_view", { page_path: pathname, page_location: location.origin + pathname, page_title: document.title });
    return () => {
      // Unmounted when the visitor enters an authenticated area: no hit may follow.
      w[`ga-disable-${measurementId}`] = true;
    };
  }, [measurementId, choice, pathname]);

  const decide = useCallback(
    (granted: boolean) => {
      const next = makeConsent(granted);
      store(next);
      setChoice(next);
      setOpen(false);
      setCustomize(false);
      if (!granted && measurementId) {
        const w = window as unknown as W;
        w[`ga-disable-${measurementId}`] = true;
        w.gtag?.("consent", "update", consentModeState(next));
        clearGaCookies();
      }
    },
    [measurementId],
  );

  if (!measurementId || !open) return null;
  return (
    <section className="ce-consent" role="dialog" aria-modal="false" aria-labelledby="ce-consent-title">
      <h2 id="ce-consent-title">{t("title")}</h2>
      <p>
        {t("body")} <Link href="/legal">{t("policy")}</Link>
      </p>
      {customize && (
        <fieldset>
          <legend className="ce-sr-only">{t("categories")}</legend>
          <label className="ce-checkbox">
            <input type="checkbox" checked disabled /> {t("necessary")}
          </label>
          <label className="ce-checkbox">
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} /> {t("analytics")}
          </label>
        </fieldset>
      )}
      <div className="ce-row">
        <button type="button" className="ce-button ce-button--small" onClick={() => decide(true)}>
          {t("accept")}
        </button>
        <button type="button" className="ce-button ce-button--secondary ce-button--small" onClick={() => decide(false)}>
          {t("reject")}
        </button>
        {customize ? (
          <button type="button" className="ce-button ce-button--ghost ce-button--small" onClick={() => decide(analytics)}>
            {t("save")}
          </button>
        ) : (
          <button type="button" className="ce-button ce-button--ghost ce-button--small" onClick={() => setCustomize(true)}>
            {t("customize")}
          </button>
        )}
      </div>
    </section>
  );
}

/** Footer control that reopens the banner (consent must be as easy to withdraw as to give). */
export function ConsentSettingsButton({ label }: { label: string }) {
  return (
    <button type="button" className="ce-link-button" onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}>
      {label}
    </button>
  );
}
